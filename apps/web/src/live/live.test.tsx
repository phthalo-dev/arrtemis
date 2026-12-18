import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { server } from '../test/server.js';
import { LiveUpdates } from '../shell/AppShell.js';
import { useArrLive } from './useArrLive.js';
import { useQbitMaindata } from './useQbitMaindata.js';
import { queryKey } from './queryKeys.js';

const hub = vi.hoisted(() => ({
  url: '',
  urls: [] as string[],
  failStarts: 0,
  handlers: {} as Record<string, (m: unknown) => void>,
  reconnected: undefined as undefined | (() => void),
  start: undefined as unknown as ReturnType<typeof import('vitest').vi.fn>,
  stop: undefined as unknown as ReturnType<typeof import('vitest').vi.fn>,
  withUrlOptions: undefined as unknown,
}));

vi.mock('@microsoft/signalr', () => {
  class HubConnectionBuilder {
    withUrl(url: string, opts: unknown) {
      hub.url = url;
      hub.urls.push(url);
      hub.withUrlOptions = opts;
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    configureLogging() {
      return this;
    }
    build() {
      hub.start = vi.fn(() =>
        hub.failStarts-- > 0 ? Promise.reject(new Error('down')) : Promise.resolve(),
      );
      hub.stop = vi.fn(() => Promise.resolve());
      return {
        on: (name: string, fn: (m: unknown) => void) => (hub.handlers[name] = fn),
        onreconnected: (fn: () => void) => (hub.reconnected = fn),
        start: hub.start,
        stop: hub.stop,
      };
    }
  }
  return {
    HubConnectionBuilder,
    HttpTransportType: { WebSockets: 1 },
    LogLevel: { Warning: 3 },
  };
});

function setup(services: ServiceStatus[] = []) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['services'], services);
  server.use(http.get('*/api/services', () => HttpResponse.json(services)));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe('arr live updates', () => {
  beforeEach(() => {
    hub.urls = [];
    hub.failStarts = 0;
  });

  test('a service that is not ok never connects', () => {
    const mk = (name: ServiceStatus['name'], state: string) =>
      ({ name, state, version: '1', minVersion: '1' }) as ServiceStatus;
    const { wrapper } = setup([
      mk('radarr', 'ok'),
      mk('sonarr', 'unreachable'),
      mk('prowlarr', 'ok'),
    ]);
    render(<LiveUpdates />, { wrapper });
    expect(hub.urls.sort()).toEqual(['/signalr/prowlarr/messages', '/signalr/radarr/messages']);
  });

  describe('start retry', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test('a failed start is retried with backoff, then invalidates [service]', async () => {
      hub.failStarts = 1;
      const { queryClient, wrapper } = setup();
      queryClient.setQueryData(queryKey('radarr', 'queue'), []);
      renderHook(() => useArrLive('radarr'), { wrapper });
      await vi.advanceTimersByTimeAsync(0);
      expect(hub.start).toHaveBeenCalledTimes(1);
      expect(queryClient.getQueryState(['radarr', 'queue'])?.isInvalidated).toBe(false);

      await vi.advanceTimersByTimeAsync(1000);
      expect(hub.start).toHaveBeenCalledTimes(2);
      expect(queryClient.getQueryState(['radarr', 'queue'])?.isInvalidated).toBe(true);
    });

    test('stop() during backoff prevents further start() calls', async () => {
      hub.failStarts = 5;
      const { wrapper } = setup();
      const { unmount } = renderHook(() => useArrLive('radarr'), { wrapper });
      await vi.advanceTimersByTimeAsync(0);
      expect(hub.start).toHaveBeenCalledTimes(1);
      unmount();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(hub.start).toHaveBeenCalledTimes(1);
    });
  });

  test('hub message {name:"movie"} invalidates ["radarr","movie"] queries only', () => {
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(queryKey('radarr', 'movie', 1), { id: 1 });
    queryClient.setQueryData(queryKey('radarr', 'queue'), []);
    queryClient.setQueryData(queryKey('sonarr', 'movie'), []);
    renderHook(() => useArrLive('radarr'), { wrapper });

    expect(hub.url).toBe('/signalr/radarr/messages');
    // WebSockets only: long polls would hit the proxy's 30 s header timeout.
    expect(hub.withUrlOptions).toEqual({ transport: 1 });
    hub.handlers.receiveMessage?.({ name: 'movie', body: { action: 'updated' } });

    expect(queryClient.getQueryState(['radarr', 'movie', 1])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['radarr', 'queue'])?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(['sonarr', 'movie'])?.isInvalidated).toBe(false);
  });

  test('reconnect after drop invalidates all ["radarr"] queries (may have missed events)', () => {
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(queryKey('radarr', 'movie', 1), { id: 1 });
    queryClient.setQueryData(queryKey('radarr', 'queue'), []);
    queryClient.setQueryData(queryKey('sonarr', 'queue'), []);
    renderHook(() => useArrLive('radarr'), { wrapper });

    hub.reconnected?.();

    expect(queryClient.getQueryState(['radarr', 'movie', 1])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['radarr', 'queue'])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['sonarr', 'queue'])?.isInvalidated).toBe(false);
  });

  test('unmount stops the connection', () => {
    const { wrapper } = setup();
    const { unmount } = renderHook(() => useArrLive('sonarr'), { wrapper });
    unmount();
    expect(hub.stop).toHaveBeenCalled();
  });
});

describe('qbittorrent maindata poller', () => {
  const qbit: ServiceStatus = {
    name: 'qbittorrent',
    state: 'ok',
    version: '5.0.0',
    minVersion: '4.6.0',
  };
  let visibility: 'visible' | 'hidden';
  let rids: string[];

  const setVisibility = (v: 'visible' | 'hidden') => {
    visibility = v;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    rids = [];
    let n = 0;
    server.use(
      http.get('*/api/qbittorrent/api/v2/sync/maindata', ({ request }) => {
        const rid = new URL(request.url).searchParams.get('rid')!;
        rids.push(rid);
        n += 1;
        if (rid === '0') {
          return HttpResponse.json({
            rid: n,
            full_update: true,
            torrents: { abc: { name: 'one', progress: 0 } },
          });
        }
        return HttpResponse.json({ rid: n, torrents: { abc: { progress: 0.5 } } });
      }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('qbit poller passes previous rid and merges deltas', async () => {
    const { wrapper } = setup([qbit]);
    const { result } = renderHook(() => useQbitMaindata(), { wrapper });
    await vi.waitFor(() => expect(result.current.data?.rid).toBe(1));
    vi.advanceTimersByTime(1500);
    await vi.waitFor(() => expect(result.current.data?.rid).toBe(2));

    expect(rids).toEqual(['0', '1']);
    expect(result.current.data?.torrents.abc).toMatchObject({ name: 'one', progress: 0.5 });
  });

  test('does not poll while qbittorrent is not ok', async () => {
    const { wrapper } = setup([{ ...qbit, state: 'unreachable' } as ServiceStatus]);
    renderHook(() => useQbitMaindata(), { wrapper });
    vi.advanceTimersByTime(5000);
    expect(rids).toEqual([]);
  });

  test('qbit poller stops when tab hidden and resumes with a full refresh (rid 0) when visible', async () => {
    const { wrapper } = setup([qbit]);
    const { result } = renderHook(() => useQbitMaindata(), { wrapper });
    await vi.waitFor(() => expect(result.current.data?.rid).toBe(1));
    vi.advanceTimersByTime(1500);
    await vi.waitFor(() => expect(rids).toEqual(['0', '1']));

    setVisibility('hidden');
    vi.advanceTimersByTime(6000);
    expect(rids).toEqual(['0', '1']);

    setVisibility('visible');
    await vi.waitFor(() => expect(rids).toEqual(['0', '1', '0']));
    vi.advanceTimersByTime(1500);
    await vi.waitFor(() => expect(rids).toHaveLength(4));
    expect(rids[3]).not.toBe('0');
  });
});
