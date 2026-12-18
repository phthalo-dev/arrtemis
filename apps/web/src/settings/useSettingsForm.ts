import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';

/** One entry of a *arr 400 validation response. */
export interface SettingsValidationIssue {
  propertyName: string;
  errorMessage: string;
}

/** Thrown by a `save` function when the server answers 400 with `[{propertyName, errorMessage}]`. */
export class SettingsValidationError extends Error {
  constructor(readonly issues: SettingsValidationIssue[]) {
    super('Validation failed');
    this.name = 'SettingsValidationError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

function getIn(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>((o, k) => (isRecord(o) ? o[k] : undefined), obj);
}

/** Immutable `obj[path] = v`: only the objects along the path are copied. */
function setIn<T>(obj: T, path: string[], v: unknown): T {
  const [head, ...rest] = path;
  if (head === undefined) return v as T;
  const base: Record<string, unknown> = isRecord(obj) ? obj : {};
  return { ...base, [head]: setIn(base[head], rest, v) } as T;
}

/** Every leaf path of `obj` (`a.b`), so server error names can be mapped onto real fields. */
function leafPaths(obj: unknown, prefix = ''): string[] {
  if (!isRecord(obj)) return [];
  return Object.entries(obj).flatMap(([k, v]) =>
    isRecord(v) ? leafPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

export interface SettingsForm<T> {
  /** Loaded value with the user's edits applied; `undefined` until the first load. */
  value: T | undefined;
  /** Sets one field (`'a.b'` for nested). Never mutates the loaded object. */
  set(path: string, v: unknown): void;
  dirty: boolean;
  /** Drops every edit and error. */
  reset(): void;
  /**
   * PUTs the full object. Resolves true on success; a failure keeps the edits. Edits made while
   * the save is in flight survive it.
   */
  submit(): Promise<boolean>;
  saving: boolean;
  isLoading: boolean;
  isError: boolean;
  /** Loads again after a failed load. */
  retry(): void;
  /** Field path → message, from a 400 validation response. */
  errors: Record<string, string>;
  /** A failure that belongs to no field (unmatched validation errors, network, 5xx). */
  formError: string | undefined;
}

/**
 * Generic load/edit/save state for one settings resource.
 *
 * Edits are kept as a path → value overlay on the loaded object, so a live refetch while the
 * user is editing updates every field they have not touched and never clobbers the ones they
 * have. `submit` PUTs the whole merged object, including fields the form does not show.
 */
export function useSettingsForm<T extends object>(
  queryKey: QueryKey,
  load: () => Promise<T>,
  save: (value: T) => Promise<T>,
  opts: {
    enabled?: boolean;
    /** Field paths the form renders for this value; an error on any other path is form-level. */
    fields?: (value: T) => string[];
    /** Shown when a 400 carries no usable issue list. */
    rejectedMessage?: string;
  } = {},
): SettingsForm<T> {
  const qc = useQueryClient();
  const query = useQuery({ queryKey, queryFn: load, enabled: opts.enabled ?? true });
  const loaded = query.data;

  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>();

  const value = useMemo(() => {
    if (!loaded) return undefined;
    return Object.entries(edits).reduce((acc, [p, v]) => setIn(acc, p.split('.'), v), loaded);
  }, [loaded, edits]);
  const dirty = Object.keys(edits).length > 0;
  // A cleared number input is NaN, which JSON would turn into null: keep the edit so the field
  // shows what the user did, flag it, and never send it.
  const localErrors = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [p, v] of Object.entries(edits)) if (Number.isNaN(v)) out[p] = 'Enter a number';
    return out;
  }, [edits]);
  const latestLocal = useRef(localErrors);
  latestLocal.current = localErrors;

  const latest = useRef({ loaded, value, edits, opts });
  latest.current = { loaded, value, edits, opts };

  const set = useCallback((path: string, v: unknown) => {
    setEdits((prev) => {
      const next = { ...prev };
      // Setting a field back to what is loaded is no edit at all.
      if (deepEqual(getIn(latest.current.loaded, path.split('.')), v)) delete next[path];
      else next[path] = v;
      return next;
    });
    setErrors((prev) => {
      if (!(path in prev)) return prev;
      const rest = { ...prev };
      delete rest[path];
      return rest;
    });
    setFormError(undefined);
  }, []);

  const clear = useCallback(() => {
    setEdits({});
    setErrors({});
    setFormError(undefined);
  }, []);

  const mutation = useMutation({ mutationFn: save });

  const submit = useCallback(async () => {
    const { value: current, edits: sent } = latest.current;
    if (!current || Object.keys(latestLocal.current).length > 0) return false;
    setErrors({});
    setFormError(undefined);
    try {
      const saved = await mutation.mutateAsync(current);
      qc.setQueryData(queryKey, saved);
      // Drop only the edits this save carried; anything changed while it was in flight stays.
      setEdits((prev) => {
        const next: Record<string, unknown> = {};
        for (const [p, v] of Object.entries(prev))
          if (!(p in sent && Object.is(sent[p], v))) next[p] = v;
        return next;
      });
      return true;
    } catch (e) {
      if (e instanceof SettingsValidationError) {
        const rendered = latest.current.opts.fields?.(current) ?? leafPaths(current);
        const paths = new Map(rendered.map((p) => [p.toLowerCase(), p]));
        const byField: Record<string, string> = {};
        const orphans: string[] = [];
        for (const issue of e.issues) {
          const path = paths.get(issue.propertyName.toLowerCase());
          if (path) byField[path] ??= issue.errorMessage;
          else orphans.push(`${issue.propertyName}: ${issue.errorMessage}`);
        }
        setErrors(byField);
        setFormError(
          orphans.length > 0
            ? orphans.join(' ')
            : e.issues.length === 0
              ? (latest.current.opts.rejectedMessage ?? 'The server rejected the change.')
              : undefined,
        );
      } else {
        setFormError(e instanceof Error ? e.message : 'Couldn’t save the changes.');
      }
      return false;
    }
    // `queryKey` is a fresh array each render; its content is what identifies the cache entry.
  }, [mutation.mutateAsync, qc, JSON.stringify(queryKey)]);

  return {
    value,
    set,
    dirty,
    reset: clear,
    submit,
    saving: mutation.isPending,
    isLoading: query.isPending,
    isError: query.isError,
    retry: () => void query.refetch(),
    errors: { ...errors, ...localErrors },
    formError,
  };
}
