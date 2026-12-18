import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { PageHeader } from '../ui/PageHeader.js';
import * as s from './styles.js';

export interface SettingsSection {
  id: string;
  label: string;
  description: string;
  /** Only sections that have a page are live; the rest are shown disabled. */
  live?: boolean;
}

/** Radarr's own order. */
export const RADARR_SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: 'media-management',
    label: 'Media Management',
    description: 'Folders, importing, file handling and permissions.',
    live: true,
  },
  { id: 'profiles', label: 'Profiles', description: 'Quality profiles and delay profiles.' },
  { id: 'quality', label: 'Quality', description: 'Size limits for each quality.' },
  {
    id: 'custom-formats',
    label: 'Custom Formats',
    description: 'Score releases by language, group and more.',
  },
  { id: 'indexers', label: 'Indexers', description: 'Where Radarr searches for releases.' },
  {
    id: 'download-clients',
    label: 'Download Clients',
    description: 'The apps Radarr hands downloads to.',
  },
  { id: 'import-lists', label: 'Import Lists', description: 'Add movies from lists you follow.' },
  { id: 'connect', label: 'Connect', description: 'Notifications and scripts on events.' },
  { id: 'metadata', label: 'Metadata', description: 'Metadata files written next to movies.' },
  { id: 'tags', label: 'Tags', description: 'Labels that tie movies to profiles and lists.' },
  { id: 'general', label: 'General', description: 'Host, security, backups and updates.' },
  { id: 'ui', label: 'UI', description: 'Calendar, dates and display options.' },
];

/**
 * The Radarr settings frame: a quiet section list on the left, the page in a capped-width
 * column on the right. Indexers, Download Clients, Import Lists and Connect have only the
 * dev-only provider harness so far, which does not exist in production builds, so every
 * section but Media Management is disabled with a "Phase 1" hint.
 */
export function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={s.page}>
      <PageHeader title="Settings" />
      <div className={s.body}>
        <nav aria-label="Settings sections">
          <ul className={s.nav}>
            {RADARR_SETTINGS_SECTIONS.map((section) => (
              <li key={section.id}>
                {section.live ? (
                  <Link
                    className={s.navLink}
                    to="/$service/settings/media-management"
                    params={{ service: 'radarr' }}
                  >
                    {section.label}
                  </Link>
                ) : (
                  <span className={s.navDisabled} aria-disabled="true">
                    {section.label}
                    <span className={s.phaseHint}>Phase 1</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <div className={s.content}>{children}</div>
      </div>
    </div>
  );
}

/** The `/radarr/settings` landing: every section with a line on what it holds. */
export function SettingsOverview() {
  return (
    <ul className={s.overview}>
      {RADARR_SETTINGS_SECTIONS.map((section) => {
        const text = (
          <span>
            <span className={s.overviewTitle} data-title>
              {section.label}
            </span>
            <span className={s.overviewText}>{section.description}</span>
          </span>
        );
        return (
          <li key={section.id}>
            {section.live ? (
              <Link
                className={`${s.overviewRow} ${s.overviewLink}`}
                to="/$service/settings/media-management"
                params={{ service: 'radarr' }}
              >
                {text}
              </Link>
            ) : (
              <div className={`${s.overviewRow} ${s.overviewDim}`} aria-disabled="true">
                {text}
                <span className={s.phaseHint}>Phase 1</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
