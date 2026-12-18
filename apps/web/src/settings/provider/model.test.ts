import type { ProviderSchema } from '@arrtemis/arr-client';
import { describe, expect, test } from 'vitest';
import { allFixtureProviders } from '../../test/fixtures.js';
import {
  applyFieldValues,
  fromFormState,
  isFieldVisible,
  isSecretField,
  type Provider,
  SECRET_MASK,
  toFormState,
} from './model.js';

const provider = (fields: NonNullable<ProviderSchema['fields']>): ProviderSchema => ({
  name: 'x',
  fields,
});

describe('model', () => {
  test('every fixture provider round-trips unchanged', () => {
    const all = allFixtureProviders();
    expect(all.length).toBeGreaterThan(0);
    for (const [id, p] of all) {
      expect(fromFormState(p, toFormState(p)), id).toEqual(p);
      expect(applyFieldValues(p, toFormState(p).fields), id).toEqual(p.fields);
    }
  });

  test('editing one field changes only that field, order and other properties kept', () => {
    const p = provider([
      { name: 'a', value: 1, type: 'number', order: 0 },
      { name: 'b', value: 'x', type: 'textbox', order: 1, label: 'B' },
    ]);
    const out = applyFieldValues(p, { b: 'y' });
    expect(out).toEqual([
      p.fields![0],
      { name: 'b', value: 'y', type: 'textbox', order: 1, label: 'B' },
    ]);
    expect(out[0]).toBe(p.fields![0]);
  });

  test('hidden and unknown-type fields preserved after edit', () => {
    const p = provider([
      { name: 'h', value: 'keep', hidden: 'hidden', type: 'textbox' },
      { name: 'k', value: [{ key: 'a', value: 'b' }], type: 'keyValueList' },
      { name: 't', value: 'a', type: 'textbox' },
    ]);
    const s = toFormState(p);
    const out = fromFormState(p, { ...s, fields: { ...s.fields, t: 'b' } });
    expect(out.fields).toEqual([p.fields![0], p.fields![1], { ...p.fields![2], value: 'b' }]);
  });

  test('values for unknown names are ignored', () => {
    const p = provider([{ name: 'a', value: 1 }]);
    expect(applyFieldValues(p, { zzz: 2 })).toEqual([{ name: 'a', value: 1 }]);
  });

  test('name, enable and tags overlay onto the provider', () => {
    const p: Provider = { name: 'n', enable: false, tags: [1], fields: [] };
    const s = toFormState(p);
    expect(fromFormState(p, { ...s, name: 'm', enable: true })).toEqual({
      ...p,
      name: 'm',
      enable: true,
    });
  });

  test('visibility rules', () => {
    expect(isFieldVisible({ hidden: 'hidden', value: 'x' })).toBe(false);
    expect(isFieldVisible({ hidden: 'hiddenIfNotSet', value: '' })).toBe(false);
    expect(isFieldVisible({ hidden: 'hiddenIfNotSet', value: null })).toBe(false);
    expect(isFieldVisible({ hidden: 'hiddenIfNotSet' })).toBe(false);
    expect(isFieldVisible({ hidden: 'hiddenIfNotSet', value: 'x' })).toBe(true);
    expect(isFieldVisible({ hidden: 'visible' })).toBe(true);
    expect(isFieldVisible({ hidden: null })).toBe(true);
  });

  test('secret detection', () => {
    expect(isSecretField({ type: 'password' })).toBe(true);
    expect(isSecretField({ type: 'textbox', privacy: 'apiKey' })).toBe(true);
    expect(isSecretField({ type: 'textbox', privacy: 'userName' })).toBe(false);
    expect(SECRET_MASK).toBe('********');
  });
});
