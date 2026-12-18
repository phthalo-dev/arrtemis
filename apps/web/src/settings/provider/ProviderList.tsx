import type { ServiceName } from '@arrtemis/server/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Drawer, Text } from '@var-ui/react';
import { useState } from 'react';
import { apiFetch } from '../../api/http.js';
import { useServices } from '../../api/services.js';
import { queryKey } from '../../live/queryKeys.js';
import { page, pageTitle } from '../../styles/app.js';
import { ProviderForm } from './ProviderForm.js';
import type { Provider, ProviderKind } from './model.js';

const apiBase = (service: ServiceName, kind: ProviderKind) =>
  `/api/${service}/api/${service === 'prowlarr' ? 'v1' : 'v3'}/${kind}`;

/**
 * Dev harness: the providers of one kind for one service, each opening `ProviderForm` in a
 * drawer. Reads `GET <kind>`; saving sends `PUT <kind>/<id>` with the form output.
 */
export function ProviderList({ service, kind }: { service: ServiceName; kind: ProviderKind }) {
  const { data: services } = useServices();
  const usable = services?.find((s) => s.name === service)?.state === 'ok';
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Provider | null>(null);

  const list = useQuery({
    queryKey: queryKey(service, kind),
    enabled: usable,
    queryFn: async (): Promise<Provider[]> => {
      const res = await apiFetch(apiBase(service, kind));
      if (!res.ok) throw new Error(`GET ${kind} failed: ${res.status}`);
      return (await res.json()) as Provider[];
    },
  });

  const save = useMutation({
    mutationFn: async (value: Provider) => {
      const res = await apiFetch(`${apiBase(service, kind)}/${value.id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(value),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
    },
    onSuccess: async () => {
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: queryKey(service, kind) });
    },
  });

  if (services && !usable) {
    return (
      <div className={page}>
        <Text tone="secondary">{service} is not available.</Text>
      </div>
    );
  }

  return (
    <div className={page}>
      <h1 className={pageTitle}>{kind}</h1>
      {list.isError ? <Text tone="danger">{list.error.message}</Text> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
        {list.data?.map((p) => (
          <Button
            key={p.id}
            appearance="outline"
            onClick={() => {
              save.reset();
              setEditing(p);
            }}
          >
            {p.name} ({p.implementationName})
          </Button>
        ))}
      </div>
      <Drawer open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <Drawer.Popup placement="end" width={560}>
          <Drawer.Header>
            <Drawer.Title>{editing?.name}</Drawer.Title>
            <Drawer.Close />
          </Drawer.Header>
          <Drawer.Body>
            {editing ? (
              <ProviderForm
                key={editing.id}
                service={service}
                kind={kind}
                value={editing}
                onSubmit={(v) => save.mutate(v)}
              />
            ) : null}
            {save.isError ? <Text tone="danger">{save.error.message}</Text> : null}
          </Drawer.Body>
        </Drawer.Popup>
      </Drawer>
    </div>
  );
}
