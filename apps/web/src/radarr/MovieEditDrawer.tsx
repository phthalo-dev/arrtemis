import { Button, Drawer, Select, Tokenizer, toast } from '@var-ui/react';
import { useState } from 'react';
import { tokenizer } from '../ui/styles.js';
import * as d from './detailStyles.js';
import { useQualityProfiles, useTags, useUpdateMovie, type Movie } from './queries.js';

type Availability = NonNullable<Movie['minimumAvailability']>;

export const AVAILABILITY: { value: Availability; label: string }[] = [
  { value: 'announced', label: 'Announced' },
  { value: 'inCinemas', label: 'In cinemas' },
  { value: 'released', label: 'Released' },
];

/** Quality profile, tags and minimum availability; saves the whole movie with `useUpdateMovie`. */
export function MovieEditDrawer({
  movie,
  open,
  onOpenChange,
}: {
  movie: Movie & { id: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Drawer.Popup placement="end" width={400} aria-label="Edit movie">
        <Drawer.Header>
          <Drawer.Title>Edit movie</Drawer.Title>
          <Drawer.Close />
        </Drawer.Header>
        <Drawer.Body>
          {/* Mounted only while open, so the form starts from the movie as it is now. */}
          {open && <EditForm movie={movie} onDone={() => onOpenChange(false)} />}
        </Drawer.Body>
      </Drawer.Popup>
    </Drawer>
  );
}

function EditForm({ movie, onDone }: { movie: Movie & { id: number }; onDone: () => void }) {
  const profiles = useQualityProfiles();
  const tags = useTags();
  const update = useUpdateMovie();

  const [profileId, setProfileId] = useState(movie.qualityProfileId);
  const [tagIds, setTagIds] = useState<number[]>(movie.tags ?? []);
  const [availability, setAvailability] = useState<Availability>(
    movie.minimumAvailability ?? 'released',
  );

  const sameTags =
    tagIds.length === (movie.tags ?? []).length && tagIds.every((id) => movie.tags?.includes(id));
  const dirty =
    profileId !== movie.qualityProfileId ||
    availability !== (movie.minimumAvailability ?? 'released') ||
    !sameTags;

  const save = async () => {
    try {
      await update.mutateAsync({
        ...movie,
        qualityProfileId: profileId,
        tags: tagIds,
        minimumAvailability: availability,
      });
      onDone();
    } catch {
      toast({
        title: 'Couldn’t save',
        description: 'Radarr didn’t accept the change.',
        tone: 'danger',
      });
    }
  };

  return (
    <form
      className={d.form}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Select
        label="Quality profile"
        options={(profiles.data ?? []).map((p) => ({ value: String(p.id), label: p.name ?? '' }))}
        value={profileId === undefined ? null : String(profileId)}
        onValueChange={(v) => v !== null && setProfileId(Number(v))}
      />
      <Select
        label="Minimum availability"
        description="When Radarr starts looking for a release."
        options={AVAILABILITY}
        value={availability}
        onValueChange={(v) => v !== null && setAvailability(v as Availability)}
      />
      <Tokenizer
        className={tokenizer}
        label="Tags"
        placeholder="Add a tag…"
        options={(tags.data ?? []).map((t) => ({ value: String(t.id), label: t.label ?? '' }))}
        value={tagIds.map(String)}
        onValueChange={(v) => setTagIds(v.map(Number))}
      />
      <div className={d.formActions}>
        <Button type="button" appearance="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button
          type="submit"
          tone="accent"
          appearance="solid"
          disabled={!dirty}
          loading={update.isPending}
        >
          Save
        </Button>
      </div>
    </form>
  );
}
