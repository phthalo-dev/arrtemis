import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { Button, Form, Text, TextField } from '@var-ui/react';
import { useState } from 'react';
import { login, sessionQuery, hasAccess, type LoginResult } from '../api/session.js';
import { safeRedirect } from '../appLocation.js';
import { authCard, authForm, authHeader, authScreen, fullWidth, wordmark } from '../styles/app.js';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const target = safeRedirect(search.redirect);
    return target ? { redirect: target } : {};
  },
  beforeLoad: ({ context, search }) => {
    // `href`, not `to` + `search`: the router re-parses the target with its own `parseSearch`,
    // so `?page=2` comes back as the number 2.
    if (hasAccess(context.session)) throw redirect({ href: safeRedirect(search.redirect) ?? '/' });
  },
  component: LoginPage,
});

const messages: Record<Exclude<LoginResult, 'ok'>, string> = {
  invalid_credentials: 'Incorrect username or password',
  too_many_attempts: 'Too many attempts. Try again in a few minutes.',
  error: 'Something went wrong. Try again.',
};

function LoginPage() {
  // Re-checked here: a route's search also carries its parents' raw params, so an unsafe
  // `redirect` that `validateSearch` dropped can still show up through the root.
  const target = safeRedirect(Route.useSearch().redirect);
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
      await router.navigate({ href: target ?? '/' });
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
