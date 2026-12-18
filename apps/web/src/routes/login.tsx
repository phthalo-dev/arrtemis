import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { Button, Form, Text, TextField } from '@var-ui/react';
import { useState } from 'react';
import { login, sessionQuery, hasAccess, type LoginResult } from '../api/session.js';
import { appLocation, safeRedirect } from '../appLocation.js';
import { authCard, authForm, authHeader, authScreen, fullWidth, wordmark } from '../styles/app.js';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const target = safeRedirect(search.redirect);
    return target ? { redirect: target } : {};
  },
  beforeLoad: ({ context, search }) => {
    if (hasAccess(context.session)) throw redirect(appLocation(search.redirect ?? '/') as never);
  },
  component: LoginPage,
});

const messages: Record<Exclude<LoginResult, 'ok'>, string> = {
  invalid_credentials: 'Incorrect username or password',
  too_many_attempts: 'Too many attempts. Try again in a few minutes.',
  error: 'Something went wrong. Try again.',
};

function LoginPage() {
  const { redirect: target } = Route.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function onSubmit(_event: unknown, data: FormData) {
    setPending(true);
    setError(undefined);
    let result: LoginResult;
    try {
      result = await login(String(data.get('username') ?? ''), String(data.get('password') ?? ''));
    } catch {
      result = 'error';
    }
    if (result === 'ok') {
      queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
      await router.navigate(appLocation(target ?? '/') as never);
      return;
    }
    setPending(false);
    setError(messages[result]);
  }

  return (
    <main className={authScreen}>
      <div className={authCard}>
        <div className={authHeader}>
          <h1 className={wordmark}>arrtemis</h1>
          <Text size="sm" tone="secondary">
            Sign in to continue
          </Text>
        </div>
        <Form className={authForm} onSubmit={onSubmit}>
          <TextField
            label="Username"
            name="username"
            autoComplete="username"
            autoFocus
            required
            size="sm"
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            size="sm"
          />
          {error && (
            <Text role="alert" size="sm" tone="danger">
              {error}
            </Text>
          )}
          <Button
            type="submit"
            tone="accent"
            appearance="solid"
            size="sm"
            loading={pending}
            className={fullWidth}
          >
            Sign in
          </Button>
        </Form>
      </div>
    </main>
  );
}
