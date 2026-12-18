import type { Torrent } from '@arrtemis/qbit-client';
import {
  AlertDialog,
  Button,
  Checkbox,
  CopyButton,
  DescriptionList,
  Drawer,
  EmptyState,
  Icon,
  IconButton,
} from '@var-ui/react';
import { useState, type ReactNode } from 'react';
import * as d from '../ui/detailStyles.js';
import { formatBytes, formatEta, formatRelativeDate, formatSpeed } from '../ui/format.js';
import { PauseIcon, PlayIcon, TrashIcon } from '../ui/icons.js';
import { StatusDot } from '../ui/StatusDot.js';
import * as s from './styles.js';
import { formatRatio, isoFromEpoch, Progress } from './TorrentList.js';
import { GROUP_TONE, isStopped, stateLabel, torrentGroup } from './torrentState.js';

const dateFmt = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** `Mar 3, 2026, 14:05 · 2 weeks ago`, or undefined when qBittorrent has no date (≤ 0). */
function when(epoch: unknown): string | undefined {
  const iso = isoFromEpoch(epoch);
  return iso ? `${dateFmt.format(new Date(iso))} · ${formatRelativeDate(iso)}` : undefined;
}

/**
 * The tracker's host, and nothing else: announce URLs carry passkeys in their path or query, so
 * the URL itself never reaches the DOM (not as text, title or label). Unparseable → undefined.
 */
export function trackerHost(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url) return undefined;
  try {
    return new URL(url).hostname || undefined;
  } catch {
    return undefined;
  }
}

const bytes = (n: unknown) => (typeof n === 'number' ? formatBytes(n) : undefined);
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/**
 * One torrent's General info, beside the list. It renders whatever the live snapshot holds, so
 * the numbers tick while it is open; if the torrent goes away it says so instead.
 */
export function TorrentDrawer({
  torrent,
  name,
  open,
  onOpenChange,
  onToggle,
  onDelete,
}: {
  /** The torrent as of the latest tick; undefined once it has been removed. */
  torrent: Torrent | undefined;
  /** Its last known name, to keep the title once it is gone. */
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (t: Torrent) => void;
  onDelete: (t: Torrent) => void;
}) {
  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Drawer.Popup placement="end" width={480} aria-label={name}>
        <Drawer.Header>
          <h2 className={s.drawerTitle}>{name}</h2>
          <Drawer.Close />
        </Drawer.Header>
        <Drawer.Body>
          {torrent ? (
            <General torrent={torrent} onToggle={onToggle} onDelete={onDelete} />
          ) : (
            <EmptyState
              className={s.removed}
              headingLevel={3}
              title="This torrent was removed"
              description="It is no longer in qBittorrent."
            />
          )}
        </Drawer.Body>
      </Drawer.Popup>
    </Drawer>
  );
}

function General({
  torrent: t,
  onToggle,
  onDelete,
}: {
  torrent: Torrent;
  onToggle: (t: Torrent) => void;
  onDelete: (t: Torrent) => void;
}) {
  const tone = GROUP_TONE[torrentGroup(t.state)];
  const stopped = isStopped(t.state);
  const items: [string, ReactNode][] = [
    ['Save path', text(t.save_path) && <span className={d.mono}>{text(t.save_path)}</span>],
    ['Category', text(t.category)],
    ['Added', when(t.added_on)],
    ['Completed', when(t.completion_on) ?? 'Not yet'],
    ['Tracker', trackerHost(t.tracker)],
    ['Ratio', formatRatio(t.ratio)],
    ['Uploaded', bytes(t.uploaded)],
    ['Downloaded', bytes(t.downloaded)],
    [
      'Hash',
      <span key="hash" className={s.hash}>
        <span className={d.mono}>{t.hash}</span>
        <CopyButton value={t.hash}>
          {({ copied, copy }) => (
            <IconButton
              size="xs"
              appearance="ghost"
              aria-label={copied ? 'Copied' : 'Copy hash'}
              icon={copied ? 'check' : 'copy'}
              onClick={copy}
            />
          )}
        </CopyButton>
      </span>,
    ],
  ];

  return (
    <div className={s.drawerBody}>
      <div className={s.summary}>
        <div className={s.summaryLine}>
          <StatusDot status={tone} label={stateLabel(t.state)} />
          <span>{formatBytes(t.size)}</span>
          {t.dlspeed > 0 && <span>↓ {formatSpeed(t.dlspeed)}</span>}
          {t.upspeed > 0 && <span>↑ {formatSpeed(t.upspeed)}</span>}
          {t.progress < 1 && <span>ETA {formatEta(t.eta)}</span>}
        </div>
        <Progress value={t.progress} tone={tone} />
        <div className={s.actions}>
          <Button size="sm" appearance="ghost" onClick={() => onToggle(t)}>
            <Icon size="sm">{stopped ? <PlayIcon /> : <PauseIcon />}</Icon>
            {stopped ? 'Resume' : 'Pause'}
          </Button>
          <IconButton
            size="sm"
            appearance="ghost"
            aria-label="Delete…"
            icon={<TrashIcon />}
            onClick={() => onDelete(t)}
          />
        </div>
      </div>
      <section aria-labelledby="torrent-general-heading">
        <h3 id="torrent-general-heading" className={d.sectionHeading}>
          General
        </h3>
        <DescriptionList
          columns="single"
          labelPosition="start"
          className={`${d.details} ${s.details}`}
        >
          {items.map(([label, value]) => (
            <DescriptionList.Item key={label} label={label}>
              {value || <span className={d.quiet}>—</span>}
            </DescriptionList.Item>
          ))}
        </DescriptionList>
      </section>
    </div>
  );
}

/**
 * Confirms a delete. Files stay on disk unless "Also delete files" is checked, and the copy
 * changes to say that deleting them is permanent.
 */
export function DeleteTorrentDialog({
  torrent,
  open,
  onOpenChange,
  onConfirm,
}: {
  torrent: Torrent | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (t: Torrent, deleteFiles: boolean) => void;
}) {
  const [deleteFiles, setDeleteFiles] = useState(false);
  // Every confirm starts with files kept, however the last one was closed.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDeleteFiles(false);
  }
  return (
    <AlertDialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <AlertDialog.Popup size="sm">
        <AlertDialog.Header>
          <AlertDialog.Title>Delete torrent?</AlertDialog.Title>
        </AlertDialog.Header>
        <AlertDialog.Description>
          <span className={s.deleteBody}>
            <span className={s.deleteName}>{torrent?.name}</span>
            {deleteFiles ? (
              <span className={s.deleteWarning}>
                Its downloaded files will be deleted from disk permanently. This can’t be undone.
              </span>
            ) : (
              <span>It is removed from qBittorrent. Downloaded files stay on disk.</span>
            )}
          </span>
        </AlertDialog.Description>
        <Checkbox size="sm" checked={deleteFiles} onCheckedChange={setDeleteFiles}>
          Also delete files
        </Checkbox>
        <AlertDialog.Actions>
          <AlertDialog.Close>
            <Button autoFocus>Cancel</Button>
          </AlertDialog.Close>
          <AlertDialog.Close>
            <Button
              tone="danger"
              appearance="solid"
              onClick={() => torrent && onConfirm(torrent, deleteFiles)}
            >
              {deleteFiles ? 'Delete with files' : 'Delete'}
            </Button>
          </AlertDialog.Close>
        </AlertDialog.Actions>
      </AlertDialog.Popup>
    </AlertDialog>
  );
}
