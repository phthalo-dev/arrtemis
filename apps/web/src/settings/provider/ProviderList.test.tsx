import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesignSystemProvider } from '@var-ui/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { server } from '../../test/server.js';
import { ProviderList } from './ProviderList.js';
import type { Provider } from './model.js';

const client: Provider = {
  id: 7,
  name: 'qBit',
  enable: true,
  implementation: 'QBittorrent',
  implementationName: 'qBittorrent',
  tags: [],
  fields: [
    { order: 0, name: 'host', label: 'Host', type: 'textbox', value: 'qbittorrent' },
    {
      order: 1,
      name: 'password',
      label: 'Password',
      type: 'password',
      privacy: 'password',
      value: '********',
    },
  ],
};

function renderList(service: 'radarr' | 'prowlarr', state: 'ok' | 'unreachable' = 'ok') {
  server.use(
    http.get('*/api/services', () =>
      HttpResponse.json([{ name: service, state, version: '1.0.0', minVersion: '1.0.0' }]),
    ),
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DesignSystemProvider>
        <ProviderList service={service} kind="downloadclient" />
      </DesignSystemProvider>
    </QueryClientProvider>,
  );
}

describe('ProviderList', () => {
  test('list, open, edit, save PUTs the form output with masked secrets preserved', async () => {
    let put: Provider | undefined;
    server.use(
      http.get('*/api/radarr/api/v3/downloadclient', () => HttpResponse.json([client])),
      http.put('*/api/radarr/api/v3/downloadclient/7', async ({ request }) => {
        put = (await request.json()) as Provider;
        return HttpResponse.json(put);
      }),
    );
    renderList('radarr');
    await userEvent.click(await screen.findByRole('button', { name: /qBit/ }));
    const host = await screen.findByLabelText('Host');
    await userEvent.clear(host);
    await userEvent.type(host, 'elsewhere');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toBeDefined());
    expect(put).toEqual({
      ...client,
      fields: [{ ...client.fields![0], value: 'elsewhere' }, client.fields![1]],
    });
    expect(put!.fields![1]!.value).toBe('********');
  });

  test('prowlarr uses /api/v1', async () => {
    let hit = false;
    server.use(
      http.get('*/api/prowlarr/api/v1/downloadclient', () => {
        hit = true;
        return HttpResponse.json([]);
      }),
    );
    renderList('prowlarr');
    await waitFor(() => expect(hit).toBe(true));
  });

  test('does not fetch when the service is not ok', async () => {
    let hit = false;
    server.use(
      http.get('*/api/radarr/api/v3/downloadclient', () => {
        hit = true;
        return HttpResponse.json([]);
      }),
    );
    renderList('radarr', 'unreachable');
    await screen.findByText(/not available/i);
    expect(hit).toBe(false);
  });
});
