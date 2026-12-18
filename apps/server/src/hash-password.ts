import { hash } from '@node-rs/argon2';

/** Argon2id hash with the same defaults the server uses for `AUTH_PASSWORD`. */
export async function hashPassword(password: string): Promise<string> {
  if (password === '') throw new Error('password must not be empty');
  return hash(password);
}

/** Reads a whole stream as a password, dropping a single trailing newline. */
export async function readStdinPassword(stream: AsyncIterable<string | Buffer>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream)
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

/** Prompts on a TTY without echoing the typed characters. */
export function promptHidden(
  input: NodeJS.ReadStream,
  output: NodeJS.WriteStream,
  prompt: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let value = '';
    output.write(prompt);
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    const finish = (err?: Error) => {
      input.setRawMode(false);
      input.pause();
      input.off('data', onData);
      output.write('\n');
      if (err) reject(err);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') return finish();
        if (ch === '\u0003') return finish(new Error('cancelled'));
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    input.on('data', onData);
  });
}

/** `hash-password` subcommand: stdin when piped, hidden prompt on a TTY. Prints the hash. */
export async function runHashPassword(): Promise<void> {
  const password = process.stdin.isTTY
    ? await promptHidden(process.stdin, process.stderr, 'Password: ')
    : await readStdinPassword(process.stdin);
  console.log(await hashPassword(password));
}

/** Entry point: prints only the message on failure, never a stack trace. */
export async function hashPasswordCli(): Promise<void> {
  try {
    await runHashPassword();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
