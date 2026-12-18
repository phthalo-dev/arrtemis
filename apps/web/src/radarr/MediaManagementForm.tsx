import {
  Button,
  EmptyState,
  Fieldset,
  NumberInput,
  Select,
  Skeleton,
  Switch,
  TextField,
} from '@var-ui/react';
import { useId, type ReactNode } from 'react';
import { SaveBar } from '../settings/SaveBar.js';
import * as s from '../settings/styles.js';
import * as ls from '../ui/listStyles.js';
import { numberInput } from '../ui/styles.js';
import type { SettingsForm } from '../settings/useSettingsForm.js';
import { useMediaManagementForm, type MediaManagementConfig } from './queries.js';

type Cfg = MediaManagementConfig;

const PROPERS: { value: NonNullable<Cfg['downloadPropersAndRepacks']>; label: string }[] = [
  { value: 'preferAndUpgrade', label: 'Prefer and upgrade' },
  { value: 'doNotUpgrade', label: 'Do not upgrade automatically' },
  { value: 'doNotPrefer', label: 'Do not prefer' },
];
const RESCAN: { value: NonNullable<Cfg['rescanAfterRefresh']>; label: string }[] = [
  { value: 'always', label: 'Always' },
  { value: 'afterManual', label: 'After manual refresh' },
  { value: 'never', label: 'Never' },
];
const FILE_DATE: { value: NonNullable<Cfg['fileDate']>; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'cinemas', label: 'Cinema release date' },
  { value: 'release', label: 'Digital release date' },
];

export function MediaManagementForm() {
  const form = useMediaManagementForm();
  const { value: v, errors } = form;

  if (form.isError)
    return (
      <EmptyState
        className={ls.empty}
        headingLevel={2}
        title="Couldn’t load media management settings"
        description="Radarr didn’t answer. It may be restarting."
        action={
          <Button size="sm" onClick={form.retry}>
            Retry
          </Button>
        }
      />
    );
  if (!v) return <MediaManagementSkeleton />;

  return (
    <>
      <form
        className={s.fields}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (form.dirty) void form.submit();
        }}
      >
        <Group legend="Folders">
          <Toggle
            form={form}
            path="createEmptyMovieFolders"
            label="Create empty movie folders"
            description="Make a folder for each movie even before a file arrives."
          />
          <Toggle
            form={form}
            path="deleteEmptyFolders"
            label="Delete empty folders"
            description="Remove a movie’s folder once its last file is deleted."
          />
        </Group>

        <Group legend="Importing">
          <Toggle
            form={form}
            path="skipFreeSpaceCheckWhenImporting"
            label="Skip free space check"
            description="Import even when Radarr can’t see how much room is left."
          />
          <NumberInput
            className={numberInput}
            label="Minimum free space (MB)"
            description="Don’t import if it would leave less than this on the disk."
            min={100}
            step={100}
            value={v.minimumFreeSpaceWhenImporting ?? 0}
            errorMessage={errors.minimumFreeSpaceWhenImporting}
            onValueChange={(n) => form.set('minimumFreeSpaceWhenImporting', n)}
          />
          <Toggle
            form={form}
            path="copyUsingHardlinks"
            label="Use hardlinks instead of copy"
            description="Link files from torrents that are still seeding instead of copying them."
          />
          <Toggle
            form={form}
            path="importExtraFiles"
            label="Import extra files"
            description="Bring along files that sit beside the movie, such as subtitles."
          />
          {v.importExtraFiles && (
            <TextInput
              form={form}
              path="extraFileExtensions"
              label="Extra file extensions"
              description="Comma-separated, for example srt, nfo."
            />
          )}
        </Group>

        <Group legend="File management">
          <Toggle
            form={form}
            path="autoUnmonitorPreviouslyDownloadedMovies"
            label="Unmonitor deleted movies"
            description="Stop monitoring a movie when its file is deleted from disk."
          />
          <Select
            label="Propers and repacks"
            description="Whether Radarr swaps in a proper or repack of a release you have."
            options={PROPERS}
            value={v.downloadPropersAndRepacks ?? null}
            errorMessage={errors.downloadPropersAndRepacks}
            onValueChange={(x) => x !== null && form.set('downloadPropersAndRepacks', x)}
          />
          <Toggle
            form={form}
            path="enableMediaInfo"
            label="Analyse video files"
            description="Read resolution, codecs and audio from files with MediaInfo."
          />
          <Select
            label="Rescan after refresh"
            description="Whether to rescan a movie’s folder when its metadata refreshes."
            options={RESCAN}
            value={v.rescanAfterRefresh ?? null}
            errorMessage={errors.rescanAfterRefresh}
            onValueChange={(x) => x !== null && form.set('rescanAfterRefresh', x)}
          />
          <Select
            label="Change file date"
            description="Set the file’s modified date from the movie’s release."
            options={FILE_DATE}
            value={v.fileDate ?? null}
            errorMessage={errors.fileDate}
            onValueChange={(x) => x !== null && form.set('fileDate', x)}
          />
          <TextInput
            form={form}
            path="recycleBin"
            label="Recycle bin"
            description="Deleted movie files go to this folder instead of being removed. Leave empty to delete them for good."
          />
          <NumberInput
            className={numberInput}
            label="Recycle bin cleanup (days)"
            description="Empty the recycle bin of files older than this. 0 turns cleanup off."
            min={0}
            value={v.recycleBinCleanupDays ?? 0}
            errorMessage={errors.recycleBinCleanupDays}
            onValueChange={(n) => form.set('recycleBinCleanupDays', n)}
          />
        </Group>

        <Group legend="Permissions">
          <Toggle
            form={form}
            path="setPermissionsLinux"
            label="Set permissions"
            description="Apply the folder mode and group below to imported files (Linux and macOS)."
          />
          <TextInput
            form={form}
            path="chmodFolder"
            label="Folder permissions"
            description="Octal mode for new folders, for example 755."
          />
          <TextInput
            form={form}
            path="chownGroup"
            label="Group"
            description="Group name or id that should own imported files."
          />
        </Group>
      </form>
      <SaveBar
        dirty={form.dirty}
        saving={form.saving}
        onSave={() => void form.submit()}
        onDiscard={form.reset}
        error={form.formError}
      />
    </>
  );
}

/** The form's shape while it loads: group legends and a few fields each. */
function MediaManagementSkeleton() {
  return (
    <div className={s.fields} aria-busy="true" aria-label="Loading media management settings">
      {[2, 3, 3].map((n, g) => (
        <div key={g} className={s.group}>
          <Skeleton style={{ width: '6rem', height: '0.6rem' }} />
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className={s.switchField} style={{ marginTop: '1.25rem' }}>
              <Skeleton style={{ width: `${30 + ((i * 37 + g * 11) % 25)}%`, height: '0.8rem' }} />
              <Skeleton style={{ width: `${45 + ((i * 23 + g * 7) % 30)}%`, height: '0.6rem' }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <Fieldset legend={legend} className={s.group} gap="lg">
      {children}
    </Fieldset>
  );
}

function TextInput({
  form,
  path,
  label,
  description,
}: {
  form: SettingsForm<Cfg>;
  path: keyof Cfg & string;
  label: string;
  description: string;
}) {
  const current = form.value?.[path];
  return (
    <TextField
      label={label}
      description={description}
      value={typeof current === 'string' ? current : ''}
      errorMessage={form.errors[path]}
      onValueChange={(x) => form.set(path, x)}
    />
  );
}

/** A switch with a one-line description under its label. */
function Toggle({
  form,
  path,
  label,
  description,
}: {
  form: SettingsForm<Cfg>;
  path: keyof Cfg & string;
  label: string;
  description: string;
}) {
  const id = useId();
  const error = form.errors[path];
  return (
    <div className={s.switchField}>
      <Switch
        checked={Boolean(form.value?.[path])}
        aria-describedby={id}
        onCheckedChange={(on) => form.set(path, on)}
      >
        {label}
      </Switch>
      <p id={id} className={s.desc} role={error ? 'alert' : undefined}>
        {error ?? description}
      </p>
    </div>
  );
}
