import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { getCommands, resetCommandRegistry, useRegisterCommands } from './registry.js';
import { isMac, shortcutKeys } from './useShortcut.js';

const ok = (name: ServiceStatus['name']): ServiceStatus => ({
  name,
  state: 'ok',
  version: '9.9.9',
  minVersion: '1.0.0',
});

function renderApp(
  path: string,
  services: ServiceStatus[] = [ok('radarr'), ok('sonarr'), ok('prowlarr')],
  session = { authenticated: false, mode: 'none' },
) {
  server.use(
    http.get('*/api/session', () => HttpResponse.json(session)),
    http.get('*/api/services', () => HttpResponse.json(services)),
  );
  const history = createMemoryHistory({ initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  render(<App router={router} />);
  return router;
}

beforeEach(() => resetCommandRegistry());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetCommandRegistry();
});

describe('command palette and shortcuts', () => {
  test('mod+k opens palette; typing filters; Enter runs command', async () => {
    const router = renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    const user = userEvent.setup();
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByPlaceholderText('Type a command…');
    await user.type(input, 'sonarr series');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sonarr/series'));
  });

  test('sequence shortcut "g m" fires; "g" then 1s pause then "m" does not', async () => {
    const router = renderApp('/radarr/calendar');
    await screen.findByRole('heading', { name: 'Calendar' });
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(0);
    await user.keyboard('g');
    vi.setSystemTime(1500);
    await user.keyboard('m');
    expect(router.state.location.pathname).toBe('/radarr/calendar');

    vi.setSystemTime(2000);
    await user.keyboard('g');
    vi.setSystemTime(2300);
    await user.keyboard('m');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
  });

  test('a non-matching key resets the sequence: g x m does not fire g m', async () => {
    const router = renderApp('/radarr/calendar');
    await screen.findByRole('heading', { name: 'Calendar' });
    await userEvent.setup().keyboard('gxm');
    expect(router.state.location.pathname).toBe('/radarr/calendar');
  });

  test('shortcuts do not fire behind the open sheet; mod+k swaps it for the palette', async () => {
    const router = renderApp('/radarr/calendar');
    await screen.findByRole('heading', { name: 'Calendar' });
    const user = userEvent.setup();
    await user.keyboard('?');
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.keyboard('gs');
    expect(router.state.location.pathname).toBe('/radarr/calendar');
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();

    await user.keyboard('{Control>}k{/Control}');
    expect(await screen.findByPlaceholderText('Type a command…')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument(),
    );
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
  });

  test('g <n> switches service; g s is relative to the current service', async () => {
    const router = renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    const user = userEvent.setup();
    await user.keyboard('g2');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sonarr/series'));
    await user.keyboard('gs');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sonarr/settings'));
  });

  test('shortcuts ignored while focus is in an input/textarea/contenteditable, except mod+k', async () => {
    const router = renderApp('/radarr/calendar');
    await screen.findByRole('heading', { name: 'Calendar' });
    const user = userEvent.setup();
    const input = document.createElement('input');
    const area = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.tabIndex = 0;
    document.body.append(input, area, editable);
    try {
      for (const el of [input, area, editable]) {
        el.focus();
        await user.keyboard('gm');
        expect(router.state.location.pathname).toBe('/radarr/calendar');
      }
      input.focus();
      await user.keyboard('{Control>}k{/Control}');
      expect(await screen.findByPlaceholderText('Type a command…')).toBeInTheDocument();
    } finally {
      input.remove();
      area.remove();
      editable.remove();
    }
  });

  test('commands unregister on unmount', () => {
    function Probe() {
      useRegisterCommands([{ id: 'probe', title: 'Probe', group: 'Test', run: () => {} }], []);
      return null;
    }
    const { unmount } = render(<Probe />);
    expect(getCommands().map((c) => c.id)).toEqual(['probe']);
    unmount();
    expect(getCommands()).toEqual([]);
  });

  test('? opens the sheet listing every registered shortcut', async () => {
    renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    await userEvent.setup().keyboard('?');
    const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(sheet).getByText('Go to Radarr › Movies')).toBeInTheDocument();
    expect(within(sheet).getByText('Go to Radarr › Settings')).toBeInTheDocument();
    expect(within(sheet).getByText('Go to Sonarr')).toBeInTheDocument();
    expect(within(sheet).getByText('Open command palette')).toBeInTheDocument();
    // Another service's section shortcuts are not live, so not listed.
    expect(within(sheet).queryByText('Go to Sonarr › Series')).not.toBeInTheDocument();
  });

  test('gated services get "Go to <Service>" but no section commands', async () => {
    renderApp('/radarr/movies', [
      ok('radarr'),
      { name: 'sonarr', state: 'unreachable', minVersion: '1.0.0' },
    ]);
    await screen.findByRole('heading', { name: 'Movies' });
    await waitFor(() => expect(getCommands().some((c) => c.id === 'go:sonarr')).toBe(true));
    const ids = getCommands().map((c) => c.id);
    expect(ids).toContain('go:radarr:movies');
    expect(ids.some((id) => id.startsWith('go:sonarr:'))).toBe(false);
  });

  test('theme commands set the preference', async () => {
    renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    await waitFor(() => expect(getCommands().some((c) => c.id === 'theme:dark')).toBe(true));
    getCommands()
      .find((c) => c.title === 'Theme: Light')!
      .run();
    expect(localStorage.getItem('arrtemis:theme')).toBe('light');
  });

  test('Sign out command exists in password mode only', async () => {
    renderApp('/radarr/movies', [ok('radarr')], { authenticated: true, mode: 'password' });
    await screen.findByRole('heading', { name: 'Movies' });
    await waitFor(() => expect(getCommands().some((c) => c.title === 'Sign out')).toBe(true));
  });

  test('no Sign out command with AUTH=none', async () => {
    renderApp('/radarr/movies', [ok('radarr')]);
    await screen.findByRole('heading', { name: 'Movies' });
    await waitFor(() => expect(getCommands().length).toBeGreaterThan(0));
    expect(getCommands().some((c) => c.title === 'Sign out')).toBe(false);
  });

  test('mod is ⌘ on macOS and Ctrl elsewhere', () => {
    expect(isMac()).toBe(false);
    expect(shortcutKeys('mod+k')).toEqual(['Ctrl', 'K']);
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    expect(isMac()).toBe(true);
    expect(shortcutKeys('mod+k')).toEqual(['⌘', 'K']);
  });
});
