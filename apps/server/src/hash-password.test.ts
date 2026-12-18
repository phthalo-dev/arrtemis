import { verify } from '@node-rs/argon2';
import { Readable } from 'node:stream';
import { expect, test } from 'vitest';
import { hashPassword, readStdinPassword } from './hash-password.js';

test('hashPassword produces an argon2id hash that verifies', async () => {
  const h = await hashPassword('hunter2');
  expect(h).toMatch(/^\$argon2id\$/);
  expect(await verify(h, 'hunter2')).toBe(true);
  expect(await verify(h, 'wrong')).toBe(false);
});

test('readStdinPassword strips one trailing newline only', async () => {
  expect(await readStdinPassword(Readable.from(['s3cret\n']))).toBe('s3cret');
  expect(await readStdinPassword(Readable.from(['s3cret\r\n']))).toBe('s3cret');
  expect(await readStdinPassword(Readable.from(['  sp ace  ']))).toBe('  sp ace  ');
  expect(await readStdinPassword(Readable.from(['a', 'b\n']))).toBe('ab');
});

test('hashPassword rejects an empty password', async () => {
  await expect(hashPassword('')).rejects.toThrow(/empty/i);
});
