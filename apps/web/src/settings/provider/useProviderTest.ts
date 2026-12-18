import type { ProviderSchema } from '@arrtemis/arr-client';
import type { ServiceName } from '@arrtemis/server/types';
import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { apiFetch } from '../../api/http.js';
import type { ProviderKind } from './model.js';

export interface ProviderValidationError {
  propertyName: string;
  errorMessage: string;
}

/** A failed provider test: 400 carries per-field validation errors, anything else a message. */
export class ProviderTestError extends Error {
  constructor(
    message: string,
    readonly errors: ProviderValidationError[] = [],
  ) {
    super(message);
    this.name = 'ProviderTestError';
  }
}

/** `POST /api/{service}/api/{v3|v1}/{kind}/test` (Prowlarr's API is v1). */
export function useProviderTest(
  service: ServiceName,
  kind: ProviderKind,
): UseMutationResult<void, ProviderTestError, ProviderSchema> {
  const version = service === 'prowlarr' ? 'v1' : 'v3';
  return useMutation<void, ProviderTestError, ProviderSchema>({
    mutationFn: async (provider) => {
      const res = await apiFetch(`/api/${service}/api/${version}/${kind}/test`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(provider),
      });
      if (res.ok) return;
      if (res.status === 400) {
        const body: unknown = await res.json().catch(() => null);
        if (Array.isArray(body)) {
          const errors = body.filter(
            (e): e is ProviderValidationError =>
              typeof e?.propertyName === 'string' && typeof e?.errorMessage === 'string',
          );
          throw new ProviderTestError('Validation failed', errors);
        }
      }
      throw new ProviderTestError(`Test failed (${res.status})`);
    },
  });
}
