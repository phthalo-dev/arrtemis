import { Dialog, Kbd } from '@var-ui/react';
import { sheetGroup, sheetHeading, sheetKeys, sheetRow } from '../styles/app.js';
import { useCommands } from './registry.js';
import { shortcutKeys } from './useShortcut.js';

/** Every shortcut that is live right now, grouped like the palette. */
export function ShortcutSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const commands = useCommands();
  const live = commands.filter((c) => c.shortcut && (!c.when || c.when()));
  const groups = new Map<string, typeof live>();
  for (const c of live) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      title="Keyboard shortcuts"
      size="md"
    >
      {[...groups].map(([group, cmds]) => (
        <section key={group} aria-label={group}>
          <h3 className={sheetHeading}>{group}</h3>
          <ul className={sheetGroup}>
            {cmds.map((c) => (
              <li key={c.id} className={sheetRow}>
                <span>{c.title}</span>
                <span className={sheetKeys}>
                  {shortcutKeys(c.shortcut!).map((k, i) => (
                    <Kbd key={i}>{k}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog.Root>
  );
}
