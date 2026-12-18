import { createFileRoute } from '@tanstack/react-router';
import { shell, shellBar, wordmark } from '../styles/app.js';

export const Route = createFileRoute('/')({ component: ShellPlaceholder });

/** Stand-in until the real shell (Task 12). */
function ShellPlaceholder() {
  return (
    <div className={shell} data-testid="app-shell">
      <header className={shellBar}>
        <span className={wordmark}>arrtemis</span>
      </header>
    </div>
  );
}
