import type { ProviderField, ProviderSchema } from '@arrtemis/arr-client';

/** `ProviderSchema` plus `enable`, which every real provider carries but the shared type omits. */
export type Provider = ProviderSchema & { enable?: boolean };

export type ProviderKind =
  | 'indexer'
  | 'downloadclient'
  | 'importlist'
  | 'notification'
  | 'metadata'
  | 'applications'
  | 'indexerproxy';

/** What the *arr sends in place of a stored secret, and expects back to keep it unchanged. */
export const SECRET_MASK = '********';

export interface ProviderFormState {
  name: string;
  enable: boolean;
  tags: number[];
  /** Editable field values keyed by `field.name`. */
  fields: Record<string, unknown>;
}

/** `hidden` never renders; `hiddenIfNotSet` renders only once it has a value. */
export function isFieldVisible(f: Partial<Pick<ProviderField, 'hidden' | 'value'>>): boolean {
  if (f.hidden === 'hidden') return false;
  if (f.hidden === 'hiddenIfNotSet')
    return f.value !== null && f.value !== undefined && f.value !== '';
  return true;
}

export function isSecretField(f: Partial<Pick<ProviderField, 'type' | 'privacy'>>): boolean {
  return f.type === 'password' || f.privacy === 'password' || f.privacy === 'apiKey';
}

export function toFormState(p: Provider): ProviderFormState {
  const fields: Record<string, unknown> = {};
  for (const f of p.fields ?? []) if (f.name != null) fields[f.name] = f.value;
  return { name: p.name ?? '', enable: p.enable ?? false, tags: [...(p.tags ?? [])], fields };
}

/**
 * The provider's `fields` with edited `value`s: same order, every other property untouched.
 * Fields whose value is unchanged (or absent from `values`) are returned as the same object.
 */
export function applyFieldValues(
  schema: Pick<ProviderSchema, 'fields'>,
  values: Record<string, unknown>,
): ProviderField[] {
  return (schema.fields ?? []).map((f) => {
    if (f.name == null || !Object.hasOwn(values, f.name)) return f;
    const next = values[f.name];
    return Object.is(next, f.value) ? f : { ...f, value: next };
  });
}

/** Overlays the edited state onto the original provider; nothing else on it changes. */
export function fromFormState(original: Provider, s: ProviderFormState): Provider {
  const out: Provider = { ...original, fields: applyFieldValues(original, s.fields) };
  if (s.name !== (original.name ?? '')) out.name = s.name;
  if (s.enable !== (original.enable ?? false)) out.enable = s.enable;
  if (s.tags.join() !== (original.tags ?? []).join()) out.tags = s.tags;
  return out;
}
