import { useRouter } from '@tanstack/react-router';
import { Button, EmptyState } from '@var-ui/react';
import { centerScreen } from '../styles/app.js';

/**
 * What a failed `/api/session` or `/api/services` load shows (5xx, network down): a calm
 * full-screen message instead of the router's default error. Retry re-runs every route load.
 */
export function ServerError() {
  const router = useRouter();
  return (
    <main className={centerScreen}>
      <EmptyState
        headingLevel={1}
        title="Can't reach the arrtemis server."
        description="Check that it is running, then try again."
        action={
          <Button size="sm" appearance="outline" onClick={() => void router.invalidate()}>
            Retry
          </Button>
        }
      />
    </main>
  );
}
