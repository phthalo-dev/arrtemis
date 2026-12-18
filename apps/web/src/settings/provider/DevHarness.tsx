import type { ProviderSchema } from '@arrtemis/arr-client';
import { Button, Text } from '@var-ui/react';
import { useState } from 'react';
import prowlarrIndexer from '../../../../../packages/arr-client/fixtures/prowlarr/indexer.schema.json';
import radarrDownloadClient from '../../../../../packages/arr-client/fixtures/radarr/downloadclient.schema.json';
import sonarrNotification from '../../../../../packages/arr-client/fixtures/sonarr/notification.schema.json';
import { page, pageTitle } from '../../styles/app.js';
import { ProviderForm } from './ProviderForm.js';
import type { Provider, ProviderKind } from './model.js';
import type { ServiceName } from '@arrtemis/server/types';

interface Sample {
  id: string;
  service: ServiceName;
  kind: ProviderKind;
  value: Provider;
}

const pick = (list: unknown, implementation: string): Provider =>
  (list as Provider[]).find((p) => p.implementation === implementation) ?? (list as Provider[])[0]!;

const samples: Sample[] = [
  {
    id: 'Radarr / Aria2',
    service: 'radarr',
    kind: 'downloadclient',
    value: pick(radarrDownloadClient, 'Aria2'),
  },
  {
    id: 'Prowlarr / Cardigann',
    service: 'prowlarr',
    kind: 'indexer',
    value: pick(prowlarrIndexer, 'Cardigann'),
  },
  {
    id: 'Sonarr / Webhook',
    service: 'sonarr',
    kind: 'notification',
    value: pick(sonarrNotification, 'Webhook'),
  },
];

/** Dev-only visual harness for `ProviderForm`; only reachable through `/dev/provider-form`. */
export default function DevHarness() {
  const [i, setI] = useState(0);
  const [submitted, setSubmitted] = useState<ProviderSchema | null>(null);
  const s = samples[i]!;
  return (
    <div className={page}>
      <h1 className={pageTitle}>Provider form</h1>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {samples.map((x, n) => (
          <Button
            key={x.id}
            appearance={n === i ? 'solid' : 'outline'}
            onClick={() => {
              setI(n);
              setSubmitted(null);
            }}
          >
            {x.id}
          </Button>
        ))}
      </div>
      <ProviderForm
        key={s.id}
        service={s.service}
        kind={s.kind}
        value={s.value}
        onSubmit={setSubmitted}
      />
      {submitted ? (
        <Text size="sm" tone="secondary">
          Submitted {submitted.fields?.length ?? 0} fields
        </Text>
      ) : null}
    </div>
  );
}
