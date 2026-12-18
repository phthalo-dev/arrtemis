import { useNavigate, useParams } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { useServices } from '../api/services.js';
import { useSession } from '../api/session.js';
import { isServiceName, serviceNames, serviceRegistry } from '../services/registry.js';
import { useSignOut } from '../shell/useSignOut.js';
import { useThemePreference, type ThemePreference } from '../theme/useThemePreference.js';
import { CommandPalette } from './CommandPalette.js';
import { useRegisterCommands, type Command } from './registry.js';
import { ShortcutSheet } from './ShortcutSheet.js';

const themes: [ThemePreference, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'System'],
];

/**
 * Registers the app's commands (navigation, theme, sign-out, palette and sheet) and renders the
 * palette and shortcut sheet. Mounted once, inside the shell.
 */
export function CommandLayer() {
  const params = useParams({ strict: false });
  const current = params.service && isServiceName(params.service) ? params.service : undefined;
  // Read at key time, so a shortcut always sees the service on screen.
  const currentRef = useRef(current);
  currentRef.current = current;

  const navigate = useNavigate();
  const { data: services } = useServices();
  const { data: session } = useSession();
  const signOut = useSignOut();
  const [, setTheme] = useThemePreference();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const configured = serviceNames.filter((n) => services?.some((s) => s.name === n));
  const okNames = new Set(services?.filter((s) => s.state === 'ok').map((s) => s.name));
  const configuredKey = configured.join();
  const okKey = [...okNames].join();
  const password = session?.mode === 'password';

  const cmds: Command[] = [
    {
      id: 'app:palette',
      title: 'Open command palette',
      group: 'General',
      shortcut: 'mod+k',
      allowInModal: true,
      run: () => {
        // Never two stacked modals: opening the palette closes the sheet.
        setSheetOpen(false);
        setPaletteOpen((o) => !o);
      },
    },
    {
      id: 'app:shortcuts',
      title: 'Show keyboard shortcuts',
      group: 'General',
      shortcut: '?',
      allowInModal: true,
      run: () => {
        setPaletteOpen(false);
        setSheetOpen(true);
      },
    },
    ...themes.map(([value, label]) => ({
      id: `theme:${value}`,
      title: `Theme: ${label}`,
      group: 'Theme',
      keywords: ['appearance', 'color mode'],
      run: () => setTheme(value),
    })),
    ...configured.flatMap((name, i): Command[] => {
      const def = serviceRegistry[name];
      const goTo: Command = {
        id: `go:${name}`,
        title: `Go to ${def.label}`,
        group: 'Services',
        keywords: [name],
        shortcut: `g ${i + 1}`,
        run: () => void navigate({ to: '/$service', params: { service: name } }),
      };
      // A gated service has no sections to go to; "Go to <Service>" still reaches the gate.
      if (!okNames.has(name)) return [goTo];
      return [
        goTo,
        ...def.sections.map((s): Command => ({
          id: `go:${name}:${s.id}`,
          title: `Go to ${def.label} › ${s.label}`,
          group: def.label,
          keywords: [`${def.label} ${s.label}`, `${name} ${s.id}`],
          shortcut: s.shortcut,
          when: () => currentRef.current === name,
          run: () =>
            void navigate({
              to: '/$service/$section',
              params: { service: name, section: s.id },
            }),
        })),
      ];
    }),
    ...(password
      ? [
          {
            id: 'auth:signout',
            title: 'Sign out',
            group: 'Account',
            run: () => void signOut(),
          },
        ]
      : []),
  ];
  useRegisterCommands(cmds, [configuredKey, okKey, password, navigate, signOut, setTheme]);

  return (
    <>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </>
  );
}
