import type { ProviderField } from '@arrtemis/arr-client';
import type { Provider as ProviderSchema } from './model.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesignSystemProvider } from '@var-ui/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { allFixtureProviders } from '../../test/fixtures.js';
import { server } from '../../test/server.js';
import { ProviderForm } from './ProviderForm.js';
import type { ProviderKind } from './model.js';

function renderForm(value: ProviderSchema, onSubmit = vi.fn(), kind: ProviderKind = 'indexer') {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <DesignSystemProvider>
        <ProviderForm service="radarr" kind={kind} value={value} onSubmit={onSubmit} />
      </DesignSystemProvider>
    </QueryClientProvider>,
  );
  return onSubmit;
}

const base = (fields: ProviderField[]): ProviderSchema => ({ name: 'Mine', enable: true, fields });

afterEach(() => vi.restoreAllMocks());

describe('ProviderForm', () => {
  test.each(allFixtureProviders())('renders %s without throwing', (_id, p) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderForm(p);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  test('advanced fields hidden until toggle', async () => {
    renderForm(
      base([
        { name: 'a', label: 'Basic', type: 'textbox', value: '', advanced: false },
        { name: 'b', label: 'Fancy', type: 'textbox', value: '', advanced: true },
      ]),
    );
    expect(screen.getByLabelText('Basic')).toBeInTheDocument();
    expect(screen.queryByLabelText('Fancy')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show advanced' }));
    expect(screen.getByLabelText('Fancy')).toBeInTheDocument();
  });

  test('hidden never renders; hiddenIfNotSet only when set', () => {
    renderForm(
      base([
        { name: 'h', label: 'Hid', type: 'textbox', value: 'x', hidden: 'hidden' },
        { name: 'u', label: 'Unset', type: 'textbox', value: '', hidden: 'hiddenIfNotSet' },
        { name: 's', label: 'IsSet', type: 'textbox', value: 'v', hidden: 'hiddenIfNotSet' },
      ]),
    );
    expect(screen.queryByLabelText('Hid')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Unset')).not.toBeInTheDocument();
    expect(screen.getByLabelText('IsSet')).toBeInTheDocument();
  });

  test('unknown type renders a disabled input labelled with the raw type and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderForm(base([{ name: 'z', label: 'Zed', type: 'mystery', value: 'q' }]));
    expect(screen.getByLabelText('mystery')).toBeDisabled();
    expect(warn).toHaveBeenCalled();
  });

  test('provider-action select is disabled with a hint', () => {
    renderForm(
      base([
        {
          name: 'p',
          label: 'Profile',
          type: 'select',
          value: 1,
          selectOptionsProviderAction: 'getProfiles',
        },
      ]),
    );
    expect(screen.getByText('Options load from radarr')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Profile/ })).toBeDisabled();
  });

  test('submit returns fields with updated values, rest untouched', async () => {
    const value = base([
      { order: 0, name: 'host', label: 'Host', type: 'textbox', value: 'a' },
      { order: 1, name: 'port', label: 'Port', type: 'number', value: 80 },
    ]);
    const onSubmit = renderForm(value);
    const host = screen.getByLabelText('Host');
    await userEvent.clear(host);
    await userEvent.type(host, 'b');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({
      ...value,
      fields: [{ ...value.fields![0], value: 'b' }, value.fields![1]],
    });
  });

  test('typing into a masked secret then erasing it still submits the mask', async () => {
    const value = base([
      { name: 'apiKey', label: 'API Key', type: 'password', privacy: 'apiKey', value: '********' },
    ]);
    const onSubmit = renderForm(value);
    const input = screen.getByLabelText('API Key');
    await userEvent.type(input, 'a');
    expect(input).toHaveValue('a');
    await userEvent.clear(input);
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('placeholder', 'Unchanged');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(value);
  });

  test('clearing a number input shows it empty', async () => {
    renderForm(base([{ name: 'port', label: 'Port', type: 'number', value: 80 }]));
    const input = screen.getByRole('textbox', { name: 'Port' });
    await userEvent.clear(input);
    expect(input).toHaveValue('');
  });

  test('masked secret shows empty "Unchanged" and is sent back masked', async () => {
    const value = base([
      { name: 'apiKey', label: 'API Key', type: 'password', privacy: 'apiKey', value: '********' },
    ]);
    const onSubmit = renderForm(value);
    const input = screen.getByLabelText('API Key');
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('placeholder', 'Unchanged');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(value);
  });

  test('Test posts to the service and shows 400 validation errors on matching fields', async () => {
    let body: ProviderSchema | undefined;
    server.use(
      http.post('*/api/radarr/api/v3/indexer/test', async ({ request }) => {
        body = (await request.json()) as ProviderSchema;
        return HttpResponse.json([{ propertyName: 'Host', errorMessage: 'Unable to connect' }], {
          status: 400,
        });
      }),
    );
    renderForm(base([{ name: 'host', label: 'Host', type: 'textbox', value: 'a' }]));
    await userEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(await screen.findByText('Unable to connect')).toBeInTheDocument();
    await waitFor(() => expect(body?.fields?.[0]?.value).toBe('a'));
  });

  test('Test uses v1 for prowlarr', async () => {
    let hit = false;
    server.use(
      http.post('*/api/prowlarr/api/v1/indexer/test', () => {
        hit = true;
        return new HttpResponse(null, { status: 200 });
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DesignSystemProvider>
          <ProviderForm service="prowlarr" kind="indexer" value={base([])} onSubmit={() => {}} />
        </DesignSystemProvider>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Test' }));
    await waitFor(() => expect(hit).toBe(true));
  });
});
