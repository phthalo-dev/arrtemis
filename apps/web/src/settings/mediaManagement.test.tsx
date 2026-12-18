import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { resetCommandRegistry } from '../commands/registry.js';
import { defaultMediaManagement } from '../mocks/radarr/library.js';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { SettingsValidationError, useSettingsForm } from './useSettingsForm.js';

const ok = (name: ServiceStatus['name']): ServiceStatus => ({
  name,
  state: 'ok',
  version: '5.9.0',
  minVersion: '5.0.0',
});

const URL_RE = /\/config\/mediamanagement/;
const base = () => JSON.parse(JSON.stringify(defaultMediaManagement())) as Record<string, unknown>;

function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  const view = render(<App router={router} />);
  return { router, queryClient, ...view };
}

/** Captures every PUT body sent to the media management endpoint. */
function putBodies() {
  const bodies: Record<string, unknown>[] = [];
  server.events.on('request:start', ({ request }) => {
    if (request.method !== 'PUT' || !URL_RE.test(request.url)) return;
    void request
      .clone()
      .json()
      .then((b) => bodies.push(b as Record<string, unknown>));
  });
  return bodies;
}

const settingsHeading = () =>
  screen.findByRole('heading', { level: 1, name: 'Settings' }, { timeout: 5000 });
/** NumberInput's label matches both its group and the input; take the input. */
const findNumber = async (label: string) =>
  (await screen.findAllByLabelText(label)).find((el) => el.tagName === 'INPUT')!;
const toggle = (name: string | RegExp) => screen.findByRole('switch', { name });

beforeEach(() => {
  server.use(
    http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
    http.get('*/api/services', () => HttpResponse.json([ok('radarr'), ok('sonarr')])),
  );
});
afterEach(() => {
  resetCommandRegistry();
  server.events.removeAllListeners();
});

describe('useSettingsForm', () => {
  function wrapper(qc: QueryClient) {
    return ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
  }
  const setup = (save = async (v: { a: number; n: { b: string }; hidden: string }) => v) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const loaded = { a: 1, n: { b: 'x' }, hidden: 'keep' };
    const hook = renderHook(() => useSettingsForm(['t', 'config'], async () => loaded, save), {
      wrapper: wrapper(qc),
    });
    return { qc, loaded, ...hook };
  };

  test('saving with no edits PUTs the full loaded object, hidden fields included', async () => {
    const saved: unknown[] = [];
    const { result, loaded } = setup(async (v) => (saved.push(v), v));
    await waitFor(() => expect(result.current.value).toEqual(loaded));
    await act(() => result.current.submit());
    expect(saved).toEqual([loaded]);
  });

  test('set does not mutate the loaded object, and setting back to the loaded value is clean', async () => {
    const { result, loaded } = setup();
    await waitFor(() => expect(result.current.value).toBeDefined());
    act(() => result.current.set('n.b', 'y'));
    expect(result.current.value).toEqual({ ...loaded, n: { b: 'y' } });
    expect(loaded.n.b).toBe('x');
    expect(result.current.dirty).toBe(true);
    act(() => result.current.set('n.b', 'x'));
    expect(result.current.dirty).toBe(false);
  });

  test('a refetch while dirty keeps the edits and takes the server value for untouched fields', async () => {
    const { result, qc } = setup();
    await waitFor(() => expect(result.current.value).toBeDefined());
    act(() => result.current.set('a', 5));
    act(() => qc.setQueryData(['t', 'config'], { a: 1, n: { b: 'x' }, hidden: 'server-new' }));
    await waitFor(() =>
      expect(result.current.value).toEqual({ a: 5, n: { b: 'x' }, hidden: 'server-new' }),
    );
    expect(result.current.dirty).toBe(true);
  });

  test('a refetch while clean just shows the new value', async () => {
    const { result, qc } = setup();
    await waitFor(() => expect(result.current.value).toBeDefined());
    act(() => qc.setQueryData(['t', 'config'], { a: 9, n: { b: 'x' }, hidden: 'keep' }));
    await waitFor(() => expect(result.current.value?.a).toBe(9));
    expect(result.current.dirty).toBe(false);
  });

  test('success caches the server response and resets dirty', async () => {
    const { result, qc } = setup(async (v) => ({ ...v, hidden: 'normalised' }));
    await waitFor(() => expect(result.current.value).toBeDefined());
    act(() => result.current.set('a', 2));
    await act(() => result.current.submit());
    expect(result.current.dirty).toBe(false);
    expect(qc.getQueryData(['t', 'config'])).toEqual({ a: 2, n: { b: 'x' }, hidden: 'normalised' });
  });

  test('validation errors map to fields case-insensitively; unmatched ones become the form error', async () => {
    const { result } = setup(async () => {
      throw new SettingsValidationError([
        { propertyName: 'N.B', errorMessage: 'Bad b' },
        { propertyName: 'Nope', errorMessage: 'Unknown thing' },
      ]);
    });
    await waitFor(() => expect(result.current.value).toBeDefined());
    act(() => result.current.set('a', 2));
    await act(() => result.current.submit());
    expect(result.current.errors).toEqual({ 'n.b': 'Bad b' });
    expect(result.current.formError).toBe('Nope: Unknown thing');
    expect(result.current.dirty).toBe(true);
    act(() => result.current.set('n.b', 'z'));
    expect(result.current.errors).toEqual({});
  });
});

describe('/radarr/settings', () => {
  test('lists every section; only Media Management is a link, the rest say Phase 1', async () => {
    renderApp('/radarr/settings');
    await settingsHeading();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(within(nav).getByRole('link', { name: 'Media Management' })).toBeVisible();
    expect(within(nav).getAllByRole('link')).toHaveLength(1);
    expect(within(nav).getAllByText('Phase 1')).toHaveLength(11);
    expect(within(nav).getByText('Custom Formats')).toBeVisible();
  });

  test('other services keep the Coming soon placeholder; media-management 404s for them', async () => {
    const { unmount } = renderApp('/sonarr/settings');
    expect(await screen.findByText('Coming soon')).toBeVisible();
    unmount();
    renderApp('/sonarr/settings/media-management');
    await waitFor(() => expect(screen.queryByText('Folders')).not.toBeInTheDocument());
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});

describe('/radarr/settings/media-management', () => {
  test('shows the grouped fields; extra extensions appear only with import extra files', async () => {
    const user = userEvent.setup();
    renderApp('/radarr/settings/media-management');
    await toggle('Create empty movie folders');
    for (const g of ['Folders', 'Importing', 'File management', 'Permissions'])
      expect(screen.getByText(g)).toBeVisible();
    expect(screen.queryByLabelText('Extra file extensions')).not.toBeInTheDocument();
    await user.click(await toggle('Import extra files'));
    expect(await screen.findByLabelText('Extra file extensions')).toHaveValue('srt');
  });

  test('shows a skeleton while loading', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    server.use(
      http.get(/\/api\/radarr\/api\/v3\/config\/mediamanagement/, async () => {
        await held;
        return HttpResponse.json(base());
      }),
    );
    renderApp('/radarr/settings/media-management');
    expect(
      await screen.findByLabelText('Loading media management settings', {}, { timeout: 3000 }),
    ).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    release();
    await toggle('Delete empty folders');
  });

  test('a failed load says so, and Retry loads it', async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get(/\/api\/radarr\/api\/v3\/config\/mediamanagement/, () =>
        fail ? new HttpResponse('down', { status: 503 }) : HttpResponse.json(base()),
      ),
    );
    renderApp('/radarr/settings/media-management');
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Couldn’t load media management settings' },
        { timeout: 3000 },
      ),
    ).toBeVisible();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await toggle('Delete empty folders')).toBeVisible();
  });

  test('no save bar until something changes; one switch edit changes only that field in the PUT', async () => {
    const user = userEvent.setup();
    const bodies = putBodies();
    renderApp('/radarr/settings/media-management');
    const sw = await toggle('Delete empty folders');
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await user.click(sw);
    expect(await screen.findByText('Unsaved changes')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ ...base(), deleteEmptyFolders: true });
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument());
  });

  test('a 400 keeps the edits and shows the message under the field (case-insensitive)', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(/\/api\/radarr\/api\/v3\/config\/mediamanagement/, () =>
        HttpResponse.json(
          [
            { propertyName: 'RecycleBin', errorMessage: 'Folder does not exist' },
            { propertyName: 'Mystery', errorMessage: 'Something else is wrong' },
          ],
          { status: 400 },
        ),
      ),
    );
    renderApp('/radarr/settings/media-management');
    const bin = await screen.findByLabelText('Recycle bin');
    await user.type(bin, '/nope');
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    expect(await screen.findByText('Folder does not exist')).toBeVisible();
    expect(await screen.findByText('Mystery: Something else is wrong')).toBeVisible();
    expect(screen.getByLabelText('Recycle bin')).toHaveValue('/nope');
    expect(screen.getByText('Unsaved changes')).toBeVisible();
  });

  test('clearing a number field blocks the save and shows an inline error; no NaN is sent', async () => {
    const user = userEvent.setup();
    const bodies = putBodies();
    renderApp('/radarr/settings/media-management');
    const field = await findNumber('Minimum free space (MB)');
    await user.clear(field);
    await user.tab(); // NumberInput commits on blur
    expect(await screen.findByText('Enter a number')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    await new Promise((r) => setTimeout(r, 100));
    expect(bodies).toHaveLength(0);
    await user.type(await findNumber('Minimum free space (MB)'), '200');
    await user.tab();
    await waitFor(() => expect(screen.queryByText('Enter a number')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ minimumFreeSpaceWhenImporting: 200 });
  });

  test.each([
    [
      'an error on an unrendered field',
      [{ propertyName: 'ScriptImportPath', errorMessage: 'Bad script' }],
      'ScriptImportPath: Bad script',
    ],
    [
      'an error on extra extensions while hidden',
      [{ propertyName: 'extraFileExtensions', errorMessage: 'Nope' }],
      'extraFileExtensions: Nope',
    ],
    ['an empty issue list', [], 'Radarr rejected the change.'],
    ['malformed issues', [{ foo: 1 }, 'x'], 'Radarr rejected the change.'],
    ['a non-array body', { message: 'boom' }, 'Radarr rejected the change.'],
  ])('a 400 with %s shows a form-level error', async (_n, body, text) => {
    const user = userEvent.setup();
    server.use(
      http.put(/\/api\/radarr\/api\/v3\/config\/mediamanagement/, () =>
        HttpResponse.json(body, { status: 400 }),
      ),
    );
    renderApp('/radarr/settings/media-management');
    await user.click(await toggle('Delete empty folders'));
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByText('Unsaved changes')).toBeVisible();
  });

  test('an edit made while a save is in flight survives the save', async () => {
    const user = userEvent.setup();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    server.use(
      http.put(/\/api\/radarr\/api\/v3\/config\/mediamanagement/, async ({ request }) => {
        const body = (await request.clone().json()) as Record<string, unknown>;
        await held;
        return HttpResponse.json(body);
      }),
    );
    renderApp('/radarr/settings/media-management');
    await user.click(await toggle('Delete empty folders'));
    await user.click(screen.getByRole('button', { name: /^Save/ }));
    await user.click(await toggle('Create empty movie folders'));
    await act(async () => {
      release();
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(await toggle('Create empty movie folders')).toBeChecked();
    expect(await toggle('Delete empty folders')).toBeChecked();
    expect(screen.getByText('Unsaved changes')).toBeVisible();
  });

  test('Discard restores the loaded values', async () => {
    const user = userEvent.setup();
    renderApp('/radarr/settings/media-management');
    const sw = await toggle('Delete empty folders');
    await user.click(sw);
    expect(sw).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(await toggle('Delete empty folders')).not.toBeChecked();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  test('mod+s saves while dirty and does nothing while clean', async () => {
    const user = userEvent.setup();
    const bodies = putBodies();
    renderApp('/radarr/settings/media-management');
    await toggle('Delete empty folders');
    await user.keyboard('{Control>}s{/Control}');
    await new Promise((r) => setTimeout(r, 50));
    expect(bodies).toHaveLength(0);
    await user.click(await toggle('Delete empty folders'));
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ deleteEmptyFolders: true });
  });

  test.each([
    ['a clean form', false],
    ['a form with another edit', true],
  ])(
    'mod+s in %s commits the number being typed, then sends one PUT with it',
    async (_n, other) => {
      const user = userEvent.setup();
      const bodies = putBodies();
      renderApp('/radarr/settings/media-management');
      if (other) await user.click(await toggle('Delete empty folders'));
      const field = await findNumber('Minimum free space (MB)');
      await user.clear(field);
      await user.type(field, '500');
      await user.keyboard('{Control>}s{/Control}');
      await waitFor(() => expect(bodies).toHaveLength(1));
      expect(bodies[0]).toMatchObject({
        minimumFreeSpaceWhenImporting: 500,
        deleteEmptyFolders: other,
      });
      await new Promise((r) => setTimeout(r, 100));
      expect(bodies).toHaveLength(1);
    },
  );

  test('leaving while dirty asks first; keep editing stays, discard leaves', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/radarr/settings/media-management');
    await user.click(await toggle('Delete empty folders'));
    await user.click(screen.getByRole('link', { name: 'Calendar' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Discard unsaved changes?')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/radarr/settings/media-management');
    expect(await toggle('Delete empty folders')).toBeChecked();

    await user.click(screen.getByRole('link', { name: 'Calendar' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Discard and leave',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/calendar'));
  });

  test('leaving while clean does not ask', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/radarr/settings/media-management');
    await toggle('Delete empty folders');
    await user.click(screen.getByRole('link', { name: 'Calendar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/calendar'));
  });
});
