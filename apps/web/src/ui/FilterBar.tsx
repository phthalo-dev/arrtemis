/**
 * FilterBar: a free-text filter plus structured filter chips.
 *
 * DRAFT of a Var UI primitive, to move to Var UI with
 * https://github.com/phthalo-dev/var-ui/issues/466. Keep it general: no domain types, every
 * field and option comes in through props, and the value is plain data the caller serializes.
 *
 * - The text input filters as you type. Esc clears it; a second Esc leaves the field.
 * - "Filter" opens a menu of fields; each select field lists its options, each range field its
 *   presets and "Custom range…".
 * - Each active clause is a chip. Its label opens an editor for that clause; × removes it.
 */
import { designTokens, typestyles } from '@var-ui/core';
import {
  Button,
  Checkbox,
  Chip,
  Icon,
  Menu,
  Popover,
  RadioGroup,
  SearchInput,
  TextField,
} from '@var-ui/react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { FilterIcon } from './icons.js';

const { style } = typestyles;
const t = designTokens;

/** One active filter: a field and its values. Select fields match any value; ranges are `[min, max]`. */
export interface FilterClause {
  field: string;
  values: string[];
}

export interface FilterOption {
  value: string;
  label: string;
  /** Leading adornment in menus and editors (a status dot, a colour). */
  icon?: ReactNode;
}

export type FilterField =
  | {
      id: string;
      label: string;
      type: 'select';
      options: FilterOption[];
      /** Several values may be chosen (any of). @default false */
      multiple?: boolean;
    }
  | {
      id: string;
      label: string;
      type: 'range';
      /** One-click ranges, e.g. decades. `''` leaves an end open. */
      presets?: { label: string; values: [string, string] }[];
      /** Accepted input, e.g. `/^\d{4}$/` for years. @default /^-?\d+(\.\d+)?$/ */
      pattern?: RegExp;
    };

export interface FilterBarProps {
  fields: FilterField[];
  value: FilterClause[];
  onChange: (next: FilterClause[]) => void;
  /** Free-text query shown in the input. */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Accessible name of the text input (and the group). @default Filter */
  label?: string;
  placeholder?: string;
  /** Ref to the text `<input>`, for a focus shortcut. */
  inputRef?: Ref<HTMLInputElement>;
  /** Trailing content on the same row (counts, view controls). */
  endContent?: ReactNode;
}

export function FilterBar({
  fields,
  value,
  onChange,
  query = '',
  onQueryChange,
  label = 'Filter',
  placeholder = 'Filter…',
  inputRef,
  endContent,
}: FilterBarProps) {
  // A field picked from "Custom range…" before it has a value: a chip with its editor open.
  const [pending, setPending] = useState<string>();
  const fieldById = new Map(fields.map((f) => [f.id, f]));

  const setClause = (field: string, values: string[]) => {
    const keep = values.some((v) => v !== '');
    const exists = value.some((c) => c.field === field);
    // An edited clause keeps its place, so chips don't jump while being edited.
    onChange(
      !keep
        ? value.filter((c) => c.field !== field)
        : exists
          ? value.map((c) => (c.field === field ? { field, values } : c))
          : [...value, { field, values }],
    );
    if (keep && pending === field) setPending(undefined);
  };

  const chips = [...value];
  if (pending && !value.some((c) => c.field === pending))
    chips.push({ field: pending, values: [] });

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (query) onQueryChange?.('');
    else e.currentTarget.blur();
  };

  return (
    <div className={s.bar} role="group" aria-label={label}>
      <SearchInput
        ref={inputRef}
        className={s.search}
        size="sm"
        aria-label={label}
        placeholder={placeholder}
        value={query}
        onValueChange={(q) => onQueryChange?.(q)}
        onKeyDown={onInputKeyDown}
        autoComplete="off"
        spellCheck={false}
      />
      {chips.map((clause) => {
        const field = fieldById.get(clause.field);
        if (!field) return null;
        return (
          <FilterChip
            key={field.id}
            field={field}
            values={clause.values}
            autoOpen={pending === field.id}
            onValuesChange={(v) => setClause(field.id, v)}
            onRemove={() => {
              if (pending === field.id) setPending(undefined);
              onChange(value.filter((c) => c.field !== field.id));
            }}
            onClosed={() => pending === field.id && setPending(undefined)}
          />
        );
      })}
      <AddFilterMenu
        fields={fields}
        value={value}
        onPick={(field, values) => setClause(field, values)}
        onCustom={(field) => setPending(field)}
      />
      {value.length > 0 && (
        <Button size="xs" appearance="ghost" className={s.quiet} onClick={() => onChange([])}>
          Clear
        </Button>
      )}
      {endContent && <div className={s.end}>{endContent}</div>}
    </div>
  );
}

function AddFilterMenu({
  fields,
  value,
  onPick,
  onCustom,
}: {
  fields: FilterField[];
  value: FilterClause[];
  onPick: (field: string, values: string[]) => void;
  onCustom: (field: string) => void;
}) {
  const current = (id: string) => value.find((c) => c.field === id)?.values ?? [];
  return (
    <Menu>
      <Menu.Trigger>
        <Button size="sm" appearance="ghost" className={s.addButton}>
          <Icon size="sm">
            <FilterIcon />
          </Icon>
          Filter
        </Button>
      </Menu.Trigger>
      <Menu.Popup aria-label="Add filter" placement="bottom start">
        {fields.map((field) =>
          field.type === 'select' ? (
            <Menu.Submenu key={field.id} label={field.label}>
              {field.options.map((o) => {
                const values = current(field.id);
                const on = values.includes(o.value);
                const next = field.multiple
                  ? on
                    ? values.filter((v) => v !== o.value)
                    : [...values, o.value]
                  : [o.value];
                return (
                  <Menu.Item
                    key={o.value}
                    id={`${field.id}:${o.value}`}
                    textValue={o.label}
                    onAction={() => onPick(field.id, next)}
                  >
                    <span className={s.option}>
                      {o.icon}
                      <span className={s.optionLabel}>{o.label}</span>
                      {on && <Icon name="check" size="sm" />}
                    </span>
                  </Menu.Item>
                );
              })}
            </Menu.Submenu>
          ) : (
            <Menu.Submenu key={field.id} label={field.label}>
              {(field.presets ?? []).map((p) => (
                <Menu.Item
                  key={p.label}
                  id={`${field.id}:${p.label}`}
                  onAction={() => onPick(field.id, p.values)}
                >
                  {p.label}
                </Menu.Item>
              ))}
              {field.presets?.length ? <Menu.Separator /> : null}
              <Menu.Item id={`${field.id}:custom`} onAction={() => onCustom(field.id)}>
                Custom range…
              </Menu.Item>
            </Menu.Submenu>
          ),
        )}
      </Menu.Popup>
    </Menu>
  );
}

/** A short summary of a clause for its chip: `Missing, Unmonitored`, `1990–1999`, `from 2010`. */
export function summarize(field: FilterField, values: string[]): string {
  if (field.type === 'select') {
    const labels = values.map((v) => field.options.find((o) => o.value === v)?.label ?? v);
    return labels.length > 2
      ? `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`
      : labels.join(', ');
  }
  const [min = '', max = ''] = values;
  const preset = field.presets?.find((p) => p.values[0] === min && p.values[1] === max);
  if (preset) return preset.label;
  if (min && max) return min === max ? min : `${min}–${max}`;
  if (min) return `from ${min}`;
  if (max) return `until ${max}`;
  return '…';
}

function FilterChip({
  field,
  values,
  autoOpen,
  onValuesChange,
  onRemove,
  onClosed,
}: {
  field: FilterField;
  values: string[];
  autoOpen: boolean;
  onValuesChange: (values: string[]) => void;
  onRemove: () => void;
  onClosed: () => void;
}) {
  const [open, setOpen] = useState(autoOpen);
  return (
    <Chip className={s.chip} onRemove={onRemove} removeLabel={`Remove ${field.label} filter`}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) onClosed();
        }}
      >
        <Popover.Trigger>
          <button type="button" className={s.chipButton} aria-label={`Edit ${field.label} filter`}>
            <span className={s.chipField}>{field.label}</span>
            <span className={s.chipValue}>{summarize(field, values)}</span>
          </button>
        </Popover.Trigger>
        <Popover.Popup placement="bottom start" aria-label={`${field.label} filter`}>
          <div className={s.editor}>
            {field.type === 'range' ? (
              <RangeEditor field={field} values={values} onChange={onValuesChange} />
            ) : field.multiple ? (
              field.options.map((o) => (
                <Checkbox
                  key={o.value}
                  size="sm"
                  checked={values.includes(o.value)}
                  onCheckedChange={(on) =>
                    onValuesChange(on ? [...values, o.value] : values.filter((v) => v !== o.value))
                  }
                >
                  <span className={s.option}>
                    {o.icon}
                    {o.label}
                  </span>
                </Checkbox>
              ))
            ) : (
              <RadioGroup
                size="sm"
                aria-label={field.label}
                options={field.options.map((o) => ({ value: o.value, label: o.label }))}
                value={values[0] ?? null}
                onValueChange={(v) => v && onValuesChange([v])}
              />
            )}
          </div>
        </Popover.Popup>
      </Popover>
    </Chip>
  );
}

function RangeEditor({
  field,
  values,
  onChange,
}: {
  field: Extract<FilterField, { type: 'range' }>;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [min, setMin] = useState(values[0] ?? '');
  const [max, setMax] = useState(values[1] ?? '');
  // Opened from the "Filter" menu, which hands focus back to its trigger as it closes: take
  // focus once that has happened.
  const fromInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const id = setTimeout(() => fromInput.current?.focus(), 30);
    return () => clearTimeout(id);
  }, []);
  const pattern = field.pattern ?? /^-?\d+(\.\d+)?$/;
  const ok = (v: string) => v === '' || pattern.test(v);
  const valid = ok(min) && ok(max) && (min !== '' || max !== '');
  const ordered = !(min && max) || Number(min) <= Number(max);

  const commit = (nextMin: string, nextMax: string) => {
    if (ok(nextMin) && ok(nextMax) && (nextMin || nextMax)) {
      if (!(nextMin && nextMax) || Number(nextMin) <= Number(nextMax)) onChange([nextMin, nextMax]);
    }
  };

  return (
    <div className={s.range}>
      <TextField
        size="sm"
        label="From"
        inputMode="numeric"
        value={min}
        ref={fromInput}
        invalid={!ok(min)}
        onValueChange={(v) => {
          setMin(v.trim());
          commit(v.trim(), max);
        }}
      />
      <TextField
        size="sm"
        label="To"
        inputMode="numeric"
        value={max}
        invalid={!ok(max) || !ordered}
        onValueChange={(v) => {
          setMax(v.trim());
          commit(min, v.trim());
        }}
      />
      {valid && !ordered && <span className={s.hint}>“From” is after “To”.</span>}
    </div>
  );
}

const s = {
  bar: style('arrtemis-filterbar', {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: t.space.xs,
    minWidth: 0,
    flex: 1,
  }),
  search: style('arrtemis-filterbar-search', {
    width: '15rem',
    maxWidth: '100%',
  }),
  addButton: style('arrtemis-filterbar-add', {
    color: t.color.text.secondary,
  }),
  quiet: style('arrtemis-filterbar-quiet', {
    color: t.color.text.secondary,
    fontWeight: 400,
  }),
  end: style('arrtemis-filterbar-end', {
    marginInlineStart: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: t.space.xs,
  }),
  chip: style('arrtemis-filterbar-chip', {
    maxWidth: '20rem',
    height: '24px',
    borderRadius: t.radius.md,
    fontWeight: 400,
    // Quieter than the default pill: a raised fill with a hairline, like the inputs beside it.
    backgroundColor: t.color.background.secondary,
    borderColor: t.color.border.subtle,
    color: t.color.text.primary,
  }),
  chipButton: style('arrtemis-filterbar-chip-button', {
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: t.space.xs,
    minWidth: 0,
    padding: 0,
    border: 'none',
    background: 'none',
    font: 'inherit',
    color: 'inherit',
    cursor: 'pointer',
  }),
  chipField: style('arrtemis-filterbar-chip-field', {
    color: t.color.text.secondary,
  }),
  chipValue: style('arrtemis-filterbar-chip-value', {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  }),
  editor: style('arrtemis-filterbar-editor', {
    display: 'flex',
    flexDirection: 'column',
    gap: t.space.xs,
    padding: t.space.sm,
    minWidth: '11rem',
  }),
  option: style('arrtemis-filterbar-option', {
    display: 'inline-flex',
    alignItems: 'center',
    gap: t.space.sm,
    width: '100%',
  }),
  optionLabel: style('arrtemis-filterbar-option-label', { flex: 1 }),
  range: style('arrtemis-filterbar-range', {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    '& > *': { minWidth: 0 },
    '& input': { minWidth: 0, width: '100%', boxSizing: 'border-box' },
    gap: t.space.sm,
    width: '15rem',
  }),
  hint: style('arrtemis-filterbar-hint', {
    gridColumn: '1 / -1',
    fontSize: t.fontSize.xs,
    color: t.color.text.secondary,
  }),
};
