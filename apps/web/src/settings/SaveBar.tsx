import { useBlocker } from '@tanstack/react-router';
import { AlertDialog, Button, Kbd } from '@var-ui/react';
import { useRegisterCommands } from '../commands/registry.js';
import { shortcutKeys } from '../commands/useShortcut.js';
import { useRef } from 'react';
import * as s from './styles.js';

export interface SaveBarProps {
  dirty: boolean;
  saving: boolean;
  onSave(): void;
  onDiscard(): void;
  /** A failure that belongs to no field; shown in the bar, where the user is looking. */
  error?: string | undefined;
}

/**
 * Sticky bottom bar of a settings page, in the content column. It exists only while the form
 * has unsaved changes. `⌘S` saves, and is live only on a page that renders one (and only while
 * dirty, so on a clean page the browser keeps its own shortcut).
 */
export function SaveBar({ dirty, saving, onSave, onDiscard, error }: SaveBarProps) {
  const latest = useRef({ dirty, saving, onSave });
  latest.current = { dirty, saving, onSave };

  useRegisterCommands(
    [
      {
        id: 'settings:save',
        title: 'Settings: Save changes',
        group: 'Settings',
        keywords: ['save', 'apply'],
        shortcut: 'mod+s',
        when: () => latest.current.dirty && !latest.current.saving,
        run: () => latest.current.onSave(),
      },
    ],
    [],
  );

  return (
    <>
      <LeaveGuard dirty={dirty} />
      {dirty && (
        <div className={s.saveBarWrap}>
          <div className={s.saveBar} role="region" aria-label="Unsaved changes">
            {error && (
              <p className={s.saveError} role="alert">
                {error}
              </p>
            )}
            <span className={s.saveLabel}>Unsaved changes</span>
            <Button appearance="ghost" size="sm" disabled={saving} onClick={onDiscard}>
              Discard
            </Button>
            <Button tone="accent" appearance="solid" size="sm" loading={saving} onClick={onSave}>
              Save
              <Kbd>{shortcutKeys('mod+s').join('')}</Kbd>
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

/** Asks before a navigation (or tab close) throws away unsaved edits. */
function LeaveGuard({ dirty }: { dirty: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: () => dirty,
    withResolver: true,
  });
  return (
    <AlertDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.();
      }}
    >
      <AlertDialog.Popup size="sm">
        <AlertDialog.Header>
          <AlertDialog.Title>Discard unsaved changes?</AlertDialog.Title>
        </AlertDialog.Header>
        <AlertDialog.Description>
          Your edits to these settings haven’t been saved. Leaving now discards them.
        </AlertDialog.Description>
        <AlertDialog.Actions>
          <AlertDialog.Close>
            <Button autoFocus>Keep editing</Button>
          </AlertDialog.Close>
          <Button tone="danger" appearance="solid" onClick={() => blocker.proceed?.()}>
            Discard and leave
          </Button>
        </AlertDialog.Actions>
      </AlertDialog.Popup>
    </AlertDialog>
  );
}
