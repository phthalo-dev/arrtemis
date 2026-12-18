import { act, renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import { useResolvedTheme, useThemePreference } from './useThemePreference.js';

test("defaults to 'system' and persists choices to localStorage['arrtemis:theme']", () => {
  const { result } = renderHook(() => useThemePreference());
  expect(result.current[0]).toBe('system');

  act(() => result.current[1]('light'));

  expect(result.current[0]).toBe('light');
  expect(localStorage.getItem('arrtemis:theme')).toBe('light');
});

test('reads a stored preference and ignores junk', () => {
  localStorage.setItem('arrtemis:theme', 'dark');
  expect(renderHook(() => useThemePreference()).result.current[0]).toBe('dark');
  localStorage.setItem('arrtemis:theme', 'sepia');
  expect(renderHook(() => useThemePreference()).result.current[0]).toBe('system');
});

test("'system' follows prefers-color-scheme; explicit choices win", () => {
  // The setup's matchMedia stub reports light.
  expect(renderHook(() => useResolvedTheme('system')).result.current).toBe('light');
  expect(renderHook(() => useResolvedTheme('dark')).result.current).toBe('dark');
});
