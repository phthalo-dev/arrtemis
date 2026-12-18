import { CommandPalette as VarCommandPalette } from '@var-ui/react';
import { useCommands } from './registry.js';
import { shortcutKeys } from './useShortcut.js';

/** ⌘K search over every registered command. Open state belongs to the caller. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const commands = useCommands();
  const items = commands.map((c) => ({
    id: c.id,
    title: c.title,
    group: c.group,
    keywords: c.keywords,
    // Hint only while the shortcut is live (the current service's sections).
    shortcut: c.shortcut && (!c.when || c.when()) ? shortcutKeys(c.shortcut) : undefined,
  }));
  return (
    <VarCommandPalette
      aria-label="Command palette"
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      // The shell binds mod+k itself so it also works from inside text fields.
      hotkey={false}
      items={items}
      placeholder="Type a command…"
      onAction={(id) => commands.find((c) => c.id === id)?.run()}
    />
  );
}
