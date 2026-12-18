import type { ServiceName } from '@arrtemis/server/types';
import { Button, Switch, Text, TextField } from '@var-ui/react';
import { useState, type FormEvent } from 'react';
import { FieldControl } from './fieldRenderers.js';
import {
  fromFormState,
  isFieldVisible,
  toFormState,
  type Provider,
  type ProviderFormState,
  type ProviderKind,
} from './model.js';
import { actions, fieldStack, form, spacer } from './styles.js';
import { useProviderTest } from './useProviderTest.js';

export interface ProviderFormProps {
  service: ServiceName;
  kind: ProviderKind;
  value: Provider;
  onSubmit(value: Provider): void;
}

export function ProviderForm({ service, kind, value, onSubmit }: ProviderFormProps) {
  const [state, setState] = useState<ProviderFormState>(() => toFormState(value));
  const [showAdvanced, setShowAdvanced] = useState(false);
  const test = useProviderTest(service, kind);

  const fields = [...(value.fields ?? [])]
    // Visibility follows the original value, so a field never vanishes while it is being edited.
    .filter((f) => f.name != null && isFieldVisible(f))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const basic = fields.filter((f) => !f.advanced);
  const advanced = fields.filter((f) => f.advanced);

  const errors = new Map<string, string>();
  for (const e of test.error?.errors ?? [])
    errors.set(e.propertyName.toLowerCase(), e.errorMessage);
  const errorFor = (name?: string | null) => (name ? errors.get(name.toLowerCase()) : undefined);
  const advancedOpen = showAdvanced || advanced.some((f) => errorFor(f.name));

  const setField = (name: string, v: unknown) =>
    setState((s) => ({ ...s, fields: { ...s.fields, [name]: v } }));
  const current = () => fromFormState(value, state);

  const render = (f: (typeof fields)[number]) => (
    <FieldControl
      key={f.name}
      field={f}
      service={service}
      value={state.fields[f.name!]}
      error={errorFor(f.name)}
      onChange={(v) => setField(f.name!, v)}
    />
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(current());
  };

  const generalError =
    test.error && test.error.errors.length === 0 ? test.error.message : undefined;

  return (
    <form className={form} onSubmit={submit} noValidate>
      <div className={fieldStack}>
        <TextField
          label="Name"
          value={state.name}
          errorMessage={errorFor('name')}
          onValueChange={(name) => setState((s) => ({ ...s, name }))}
        />
        {'enable' in value ? (
          <Switch
            checked={state.enable}
            onCheckedChange={(enable) => setState((s) => ({ ...s, enable }))}
          >
            Enable
          </Switch>
        ) : null}
        {/* TODO(phase-1): render top-level `tags` once the tag list query exists; they are kept as is. */}
        {basic.map(render)}
        {advanced.length > 0 ? (
          <Button type="button" appearance="ghost" onClick={() => setShowAdvanced((v) => !v)}>
            {advancedOpen ? 'Hide advanced' : 'Show advanced'}
          </Button>
        ) : null}
        {advancedOpen ? advanced.map(render) : null}
      </div>
      {generalError ? (
        <Text size="sm" tone="danger" role="alert">
          {generalError}
        </Text>
      ) : null}
      {test.isSuccess ? (
        <Text size="sm" tone="secondary" role="status">
          Test passed
        </Text>
      ) : null}
      <div className={actions}>
        <Button
          type="button"
          appearance="outline"
          loading={test.isPending}
          onClick={() => test.mutate(current())}
        >
          Test
        </Button>
        <span className={spacer} />
        <Button type="submit" tone="accent" appearance="solid">
          Save
        </Button>
      </div>
    </form>
  );
}
