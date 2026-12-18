import type { RadarrComponents } from '@arrtemis/arr-client';
import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { radarrImageUrl, useMovie, useMovies, useUpdateMovie } from '../radarr/queries.js';
import { server } from '../test/server.js';
import { PageHeader } from './PageHeader.js';
import { Poster } from './Poster.js';
import { StatusDot } from './StatusDot.js';

type Movie = RadarrComponents['schemas']['MovieResource'];
const svc = (state: string) =>
  [{ name: 'radarr', state, version: '5', minVersion: '5' }] as unknown as ServiceStatus[];

function setup(state = 'ok') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['services'], svc(state));
  server.use(http.get('*/api/services', () => HttpResponse.json(svc(state))));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe('StatusDot', () => {
  test('exposes its label to screen readers', () => {
    render(<StatusDot status="missing" />);
    expect(screen.getByText('Missing')).toBeInTheDocument();
  });
  test('hideLabel keeps the label for screen readers, visually hidden', () => {
    render(<StatusDot status="error" hideLabel />);
    expect(screen.getByText('Error').className).toContain('sr-only');
  });
  test('uses a custom label', () => {
    render(<StatusDot status="ok" label="On disk" />);
    expect(screen.getByText('On disk')).toBeInTheDocument();
  });
});

describe('Poster', () => {
  test('falls back to a title card when the image errors', () => {
    render(<Poster src="/x.jpg" title="Heat" />);
    fireEvent.error(screen.getByRole('img', { name: 'Heat' }));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Heat')).toBeInTheDocument();
  });
  test('falls back without a src', () => {
    render(<Poster title="Alien" />);
    expect(screen.getByText('Alien')).toBeInTheDocument();
  });
});

describe('Poster src changes', () => {
  test('a new src after an error tries the image again', () => {
    const { rerender } = render(<Poster src="/bad.jpg" title="Heat" />);
    fireEvent.error(screen.getByRole('img', { name: 'Heat' }));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    rerender(<Poster src="/good.jpg" title="Heat" />);
    expect(screen.getByRole('img', { name: 'Heat' })).toHaveAttribute('src', '/good.jpg');
  });
  test('a new src after a load shows the skeleton again', () => {
    const { container, rerender } = render(<Poster src="/a.jpg" title="Heat" />);
    fireEvent.load(screen.getByRole('img', { name: 'Heat' }));
    expect(container.querySelector('[class*="skeleton"]')).toBeNull();
    rerender(<Poster src="/b.jpg" title="Heat" />);
    expect(container.querySelector('[class*="skeleton"]')).not.toBeNull();
  });
});

describe('PageHeader', () => {
  test('renders title, count and actions', () => {
    render(<PageHeader title="Movies" count={300} actions={<button>Add</button>} />);
    expect(screen.getByRole('heading', { name: 'Movies' })).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});

describe('radarrImageUrl', () => {
  test('uses the proxied local url, never remoteUrl', () => {
    const m = {
      id: 1,
      images: [
        { coverType: 'poster', url: '/MediaCover/1/poster.jpg', remoteUrl: 'https://x/y.jpg' },
      ],
    } as Movie;
    expect(radarrImageUrl(m, 'poster')).toBe('/api/radarr/MediaCover/1/poster.jpg');
    expect(radarrImageUrl(m, 'fanart')).toBeUndefined();
  });
  test('strips the URL base Radarr already wrote into the image url', () => {
    const m = {
      id: 1,
      images: [{ coverType: 'poster', url: '/radarr/MediaCover/1/poster.jpg?lastWrite=1' }],
    } as Movie;
    expect(radarrImageUrl(m, 'poster')).toBe('/api/radarr/MediaCover/1/poster.jpg?lastWrite=1');
  });
  test('an image url outside MediaCover is not proxied', () => {
    const m = { id: 1, images: [{ coverType: 'poster', url: '/elsewhere/p.jpg' }] } as Movie;
    expect(radarrImageUrl(m, 'poster')).toBeUndefined();
  });
  test('honours a non-empty base path', () => {
    const base = document.createElement('base');
    base.href = '/arrtemis/';
    document.head.prepend(base);
    try {
      const m = { id: 1, images: [{ coverType: 'poster', url: '/MediaCover/1/p.jpg' }] } as Movie;
      expect(radarrImageUrl(m, 'poster')).toBe('/arrtemis/api/radarr/MediaCover/1/p.jpg');
    } finally {
      base.remove();
    }
  });
});

describe('radarr queries', () => {
  test('are gated on the service status', async () => {
    const { wrapper } = setup('unreachable');
    let hits = 0;
    server.use(http.get('*/api/radarr/api/v3/movie', () => (hits++, HttpResponse.json([]))));
    const { result } = renderHook(() => useMovies(), { wrapper });
    await new Promise((r) => setTimeout(r, 50));
    expect(hits).toBe(0);
    expect(result.current.fetchStatus).toBe('idle');
  });

  test('useMovies loads when ok', async () => {
    const { wrapper } = setup();
    server.use(
      http.get('*/api/radarr/api/v3/movie', () => HttpResponse.json([{ id: 1, title: 'A' }])),
    );
    const { result } = renderHook(() => useMovies(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
  });

  test('useUpdateMovie applies optimistically, then rolls back on a 500', async () => {
    const { wrapper, queryClient } = setup();
    const movie = { id: 7, title: 'A', monitored: true } as Movie & { id: number };
    server.use(
      http.get('*/api/radarr/api/v3/movie', () => HttpResponse.json([movie])),
      http.get('*/api/radarr/api/v3/movie/7', () => HttpResponse.json(movie)),
      http.put('*/api/radarr/api/v3/movie/7', async () => {
        await new Promise((r) => setTimeout(r, 300));
        return HttpResponse.json({ message: 'boom' }, { status: 500 });
      }),
    );
    const { result } = renderHook(
      () => ({ list: useMovies(), one: useMovie(7), upd: useUpdateMovie() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    await waitFor(() => expect(result.current.one.data).toBeDefined());

    result.current.upd.mutate({ ...movie, monitored: false });
    await waitFor(() =>
      expect((queryClient.getQueryData(['radarr', 'movie', 7]) as Movie).monitored).toBe(false),
    );
    expect((queryClient.getQueryData(['radarr', 'movie']) as Movie[])[0]!.monitored).toBe(false);

    await waitFor(() => expect(result.current.upd.isError).toBe(true));
    expect((queryClient.getQueryData(['radarr', 'movie', 7]) as Movie).monitored).toBe(true);
    expect((queryClient.getQueryData(['radarr', 'movie']) as Movie[])[0]!.monitored).toBe(true);
  });
});
