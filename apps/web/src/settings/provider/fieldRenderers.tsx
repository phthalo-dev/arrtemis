import type { ProviderField } from '@arrtemis/arr-client';
import {
  Link,
  MultiSelector,
  NumberInput,
  PasswordInput,
  Select,
  Switch,
  TextAreaField,
  TextField,
  Tokenizer,
} from '@var-ui/react';
import type { ReactNode } from 'react';
import { numberInput, tokenizer } from '../../ui/styles.js';
import { hint, switchRow } from './styles.js';
import { isSecretField, SECRET_MASK } from './model.js';

export interface FieldControlProps {
  field: ProviderField;
  value: unknown;
  onChange(value: unknown): void;
  error?: string | undefined;
  /** The service the provider belongs to, for provider-action select hints. */
  service: string;
}

const warned = new Set<string>();

/** Plain text of an `info` value: the *arr sends small HTML snippets (links), never rendered raw. */
const stripHtml = (s: string) => s.replace(/<[^>]*>/g, '');

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));

function describe(field: ProviderField): ReactNode {
  if (!field.helpText && !field.helpLink) return undefined;
  return (
    <>
      {field.helpText}
      {field.helpText && field.helpLink ? ' ' : null}
      {field.helpLink ? (
        <Link href={field.helpLink} target="_blank" rel="noreferrer">
          More info
        </Link>
      ) : null}
    </>
  );
}

const label = (f: ProviderField) => f.label ?? f.name ?? '';

export function FieldControl(props: FieldControlProps) {
  const { field, value, onChange, error } = props;
  const common = { label: label(field), description: describe(field), errorMessage: error };
  const invalid = error ? true : undefined;

  if (isSecretField(field)) {
    // The *arr sends secrets masked. An empty input means "unchanged", decided from the ORIGINAL
    // value so typing then erasing cannot wipe it. Deliberately clearing a secret is not
    // supported here, which matches the *arr UI.
    const originalMasked = field.value === SECRET_MASK;
    const shown = value === SECRET_MASK ? '' : str(value);
    return (
      <PasswordInput
        {...common}
        invalid={invalid}
        autoComplete="new-password"
        placeholder={
          originalMasked && shown === '' ? 'Unchanged' : (field.placeholder ?? undefined)
        }
        value={shown}
        onValueChange={(v) => onChange(v === '' && originalMasked ? SECRET_MASK : v)}
      />
    );
  }

  switch (field.type) {
    case 'textbox':
    case 'url':
    case 'path':
    case 'filePath':
      return (
        <TextField
          {...common}
          invalid={invalid}
          placeholder={field.placeholder ?? undefined}
          value={str(value)}
          onValueChange={onChange}
        />
      );
    case 'textArea':
      return (
        <TextAreaField {...common} invalid={invalid} value={str(value)} onValueChange={onChange} />
      );
    case 'number':
      return (
        <NumberInput
          {...common}
          className={numberInput}
          invalid={invalid}
          // NaN is how NumberInput shows an empty value while staying controlled.
          value={typeof value === 'number' ? value : NaN}
          formatOptions={{ useGrouping: false, maximumFractionDigits: field.isFloat ? 10 : 0 }}
          onValueChange={(v) => onChange(Number.isNaN(v) ? null : v)}
        />
      );
    case 'checkbox':
      return (
        <div className={switchRow}>
          <Switch checked={value === true} onCheckedChange={onChange}>
            {label(field)}
          </Switch>
          {common.description ? <p className={hint}>{common.description}</p> : null}
        </div>
      );
    case 'select':
      return <SelectField {...props} />;
    case 'tag':
    case 'device':
      return (
        <Tokenizer
          {...common}
          className={tokenizer}
          invalid={invalid}
          options={[]}
          placeholder={field.placeholder ?? undefined}
          value={Array.isArray(value) ? value.map(String) : []}
          onValueChange={onChange}
        />
      );
    case 'info':
      return (
        <div className={switchRow}>
          <strong>{label(field)}</strong>
          <p className={hint}>{stripHtml(str(value))}</p>
          {field.helpLink ? (
            <Link href={field.helpLink} target="_blank" rel="noreferrer">
              More info
            </Link>
          ) : null}
        </div>
      );
    case 'keyValueList':
      return (
        <TextAreaField
          label={label(field)}
          description="Not editable in arrtemis yet; the value is kept as is."
          disabled
          value={JSON.stringify(value ?? [], null, 2)}
        />
      );
    case 'oAuth':
    case 'cardigannCaptcha':
      return (
        <TextField
          label={label(field)}
          description={`${field.type} fields are not supported in arrtemis yet; the value is kept as is.`}
          disabled
          value={str(value)}
        />
      );
    default:
      if (import.meta.env.DEV && !warned.has(String(field.type))) {
        warned.add(String(field.type));
        console.warn(`ProviderForm: unsupported field type "${field.type}" (${field.name})`);
      }
      return (
        <TextField
          label={String(field.type)}
          description={`${label(field)}: unsupported field type; the value is kept as is.`}
          disabled
          value={typeof value === 'object' && value !== null ? JSON.stringify(value) : str(value)}
        />
      );
  }
}

function SelectField({ field, value, onChange, error, service }: FieldControlProps) {
  const common = { label: label(field), description: describe(field), errorMessage: error };
  if (field.selectOptionsProviderAction) {
    // TODO(phase-1): call the provider action (`field.selectOptionsProviderAction`) to load options.
    return (
      <Select
        label={common.label}
        description={`Options load from ${service}`}
        disabled
        options={[]}
        value={null}
      />
    );
  }
  const raw = field.selectOptions ?? [];
  const options = raw.map((o) => ({
    value: String(o.value),
    label: o.name ?? String(o.value),
  }));
  const fromKey = (k: string) => raw.find((o) => String(o.value) === k)?.value ?? k;
  if (Array.isArray(value)) {
    return (
      <MultiSelector
        {...common}
        invalid={error ? true : undefined}
        options={options}
        value={value.map(String)}
        onValueChange={(keys) => onChange(keys.map(fromKey))}
      />
    );
  }
  return (
    <Select
      {...common}
      invalid={error ? true : undefined}
      options={options}
      value={value == null ? null : String(value)}
      onValueChange={(k) => onChange(k == null ? null : fromKey(k))}
    />
  );
}
