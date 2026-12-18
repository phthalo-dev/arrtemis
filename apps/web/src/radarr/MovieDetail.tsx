import { Link } from '@tanstack/react-router';
import {
  AlertDialog,
  Button,
  DescriptionList,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Switch,
  Tabs,
  toast,
} from '@var-ui/react';
import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useRegisterCommands } from '../commands/registry.js';
import { formatBytes, formatRuntime } from '../ui/format.js';
import { PencilIcon, TrashIcon } from '../ui/icons.js';
import { Poster } from '../ui/Poster.js';
import { StatusDot } from '../ui/StatusDot.js';
import { isIdle } from '../ui/useListKeyboard.js';
import * as d from './detailStyles.js';
import { AVAILABILITY, MovieEditDrawer } from './MovieEditDrawer.js';
import { MovieFiles } from './MovieFiles.js';
import { MovieHistory } from './MovieHistory.js';
import { STATUS_LABEL } from './MovieTable.js';
import {
  isNotFound,
  radarrImageUrl,
  useMovie,
  useMovieSearch,
  useQualityProfiles,
  useUpdateMovie,
  type Movie,
} from './queries.js';
import { movieStatus } from './status.js';
import { usePosterAccent } from './usePosterAccent.js';

export const MOVIE_TABS = ['overview', 'files', 'history'] as const;
export type MovieTab = (typeof MOVIE_TABS)[number];

// TODO(queue): as on the list, queued movies read as missing until there is a queue hook.
const NO_QUEUE = new Set<number>();

export interface MovieDetailProps {
  movieId: number;
  tab: MovieTab;
  onTabChange: (tab: MovieTab) => void;
  /** Back to the list: to the exact list the user came from when there is one. */
  onBack: () => void;
}

/** One movie: backdrop band, poster and title block, actions, and Overview/Files/History tabs. */
export function MovieDetail({ movieId, tab, onTabChange, onBack }: MovieDetailProps) {
  const movie = useMovie(movieId);
  const update = useUpdateMovie();
  const search = useMovieSearch();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const data = movie.data ? { ...movie.data, id: movieId } : undefined;

  // A second toggle before the first PUT settles would race it; ignore it instead.
  const toggling = useRef(false);
  const toggleMonitored = () => {
    const m = data;
    if (!m || toggling.current) return;
    toggling.current = true;
    update.mutate(
      { ...m, monitored: !m.monitored },
      {
        onError: () =>
          toast({
            title: 'Couldn’t change monitoring',
            description: 'Radarr didn’t accept it.',
            tone: 'danger',
          }),
        onSettled: () => {
          toggling.current = false;
        },
      },
    );
  };
  const startSearch = () => {
    const m = data;
    if (!m) return;
    search.mutate(m.id, {
      onSuccess: () => toast({ title: 'Searching for movie', description: m.title ?? undefined }),
      onError: () =>
        toast({
          title: 'Couldn’t start a search',
          description: 'Radarr didn’t answer.',
          tone: 'danger',
        }),
    });
  };
  // Commands register once; they reach this render's data and handlers through the ref.
  const latest = useRef({ data, onBack, toggleMonitored, startSearch });
  latest.current = { data, onBack, toggleMonitored, startSearch };

  const loaded = () => isIdle() && !!latest.current.data;
  useRegisterCommands(
    [
      {
        id: 'movie:back',
        title: 'Movie: Back to movies',
        group: 'Movie',
        keywords: ['list', 'close', 'escape'],
        shortcut: 'escape',
        when: isIdle,
        run: () => latest.current.onBack(),
      },
      {
        id: 'movie:monitor',
        title: 'Movie: Toggle monitored',
        group: 'Movie',
        keywords: ['monitor', 'unmonitor'],
        shortcut: 'm',
        when: loaded,
        run: () => latest.current.toggleMonitored(),
      },
      {
        id: 'movie:search',
        title: 'Movie: Search',
        group: 'Movie',
        keywords: ['indexers', 'find release'],
        shortcut: 's',
        when: loaded,
        run: () => latest.current.startSearch(),
      },
      {
        id: 'movie:edit',
        title: 'Movie: Edit',
        group: 'Movie',
        keywords: ['quality profile', 'tags', 'availability'],
        shortcut: 'e',
        when: loaded,
        run: () => latest.current.data && setEditOpen(true),
      },
      {
        id: 'movie:delete',
        title: 'Movie: Delete…',
        group: 'Movie',
        keywords: ['remove'],
        run: () => latest.current.data && setDeleteOpen(true),
      },
    ],
    [],
  );

  if (movie.isError) {
    return isNotFound(movie.error) ? (
      <MovieNotFound />
    ) : (
      <div className={d.notFound}>
        <EmptyState
          headingLevel={1}
          title="Couldn’t load this movie"
          description="Radarr didn’t answer. It may be restarting."
          action={
            <Button size="sm" onClick={() => void movie.refetch()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }
  if (!data) return <MovieDetailSkeleton onBack={onBack} />;

  return (
    <LoadedMovie
      movie={data}
      tab={tab}
      onTabChange={onTabChange}
      onBack={onBack}
      searchPending={search.isPending}
      onToggleMonitored={toggleMonitored}
      onSearch={startSearch}
      editOpen={editOpen}
      onEditOpenChange={setEditOpen}
      deleteOpen={deleteOpen}
      onDeleteOpenChange={setDeleteOpen}
    />
  );
}

function LoadedMovie({
  movie,
  tab,
  onTabChange,
  onBack,
  searchPending,
  onToggleMonitored,
  onSearch,
  editOpen,
  onEditOpenChange,
  deleteOpen,
  onDeleteOpenChange,
}: {
  movie: Movie & { id: number };
  tab: MovieTab;
  onTabChange: (tab: MovieTab) => void;
  onBack: () => void;
  searchPending: boolean;
  onToggleMonitored: () => void;
  onSearch: () => void;
  editOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
  deleteOpen: boolean;
  onDeleteOpenChange: (open: boolean) => void;
}) {
  const title = movie.title ?? '';
  const poster = radarrImageUrl(movie, 'poster');
  const fanart = radarrImageUrl(movie, 'fanart');
  const accent = usePosterAccent(poster);
  const status = movieStatus(movie, NO_QUEUE);
  const file = movie.movieFile;
  const quality = file?.quality?.quality?.name;
  const size = movie.sizeOnDisk || file?.size || 0;

  const style = accent ? ({ '--movie-accent': accent } as CSSProperties) : undefined;

  return (
    <div className={d.page} style={style}>
      <Backdrop src={fanart}>
        <Crumbs title={title} onBack={onBack} />
      </Backdrop>

      <div className={d.hero}>
        <div className={d.poster}>
          <Poster src={poster} title={title} />
        </div>
        <div className={d.titleBlock}>
          <h1 className={d.title} title={title}>
            {title}
          </h1>
          <div className={`${d.meta} ${d.dotted}`} data-testid="movie-meta">
            {movie.year ? <span>{movie.year}</span> : null}
            {movie.runtime ? <span>{formatRuntime(movie.runtime)}</span> : null}
            {movie.certification ? (
              <span>
                <span className={d.cert}>{movie.certification}</span>
              </span>
            ) : null}
            {movie.genres?.length ? (
              <span className={d.genres}>
                {movie.genres.map((g) => (
                  <span key={g}>{g}</span>
                ))}
              </span>
            ) : null}
          </div>
          <div className={`${d.statusLine} ${d.dotted}`}>
            <span>
              <StatusDot status={status} label={STATUS_LABEL[status]} />
            </span>
            {movie.hasFile ? (
              <>
                {quality ? <span>{quality}</span> : null}
                {size ? <span>{formatBytes(size)}</span> : null}
              </>
            ) : (
              <span>No file</span>
            )}
          </div>
        </div>
        <div className={d.actions}>
          <Switch size="sm" checked={!!movie.monitored} onCheckedChange={onToggleMonitored}>
            Monitored
          </Switch>
          <span className={d.actionsDivider} aria-hidden="true" />
          <Button size="sm" appearance="ghost" loading={searchPending} onClick={onSearch}>
            <Icon size="sm" name="search" />
            Search
          </Button>
          <Button size="sm" appearance="ghost" onClick={() => onEditOpenChange(true)}>
            <Icon size="sm">
              <PencilIcon />
            </Icon>
            Edit
          </Button>
          <IconButton
            size="sm"
            appearance="ghost"
            aria-label="Delete"
            icon={<TrashIcon />}
            onClick={() => onDeleteOpenChange(true)}
          />
        </div>
      </div>

      <Tabs
        className={d.tabsWrap}
        size="sm"
        value={tab}
        onValueChange={(v) => onTabChange(v as MovieTab)}
        tabs={[
          { value: 'overview', label: 'Overview', content: <Overview movie={movie} /> },
          { value: 'files', label: 'Files', content: <MovieFiles movieId={movie.id} /> },
          { value: 'history', label: 'History', content: <MovieHistory movieId={movie.id} /> },
        ]}
      />

      <MovieEditDrawer movie={movie} open={editOpen} onOpenChange={onEditOpenChange} />
      <DeleteDialog title={title} open={deleteOpen} onOpenChange={onDeleteOpenChange} />
    </div>
  );
}

/**
 * The art band: fanart at low opacity under a fade into the page background. With no fanart
 * (or one that fails to load) it is a plain raised surface with no image element at all.
 */
function Backdrop({ src, children }: { src?: string | undefined; children: ReactNode }) {
  const [state, setState] = useState<{ src?: string; loaded: boolean; failed: boolean }>({
    loaded: false,
    failed: false,
  });
  const current = state.src === src ? state : { src, loaded: false, failed: false };
  const art = src && !current.failed;
  return (
    <section className={d.band} data-testid="movie-backdrop" data-art={art ? 'fanart' : 'none'}>
      {art ? (
        <>
          <img
            className={d.bandImg}
            src={src}
            alt=""
            decoding="async"
            data-loaded={current.loaded ? '' : undefined}
            onLoad={() => setState({ src, loaded: true, failed: false })}
            onError={() => setState({ src, loaded: false, failed: true })}
          />
          <div className={d.bandFade} />
        </>
      ) : null}
      {children}
    </section>
  );
}

function Crumbs({ title, onBack }: { title?: string; onBack: () => void }) {
  const onClick = (e: MouseEvent) => {
    // Plain clicks go back to the list as it was; modified clicks keep the link's own behaviour.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onBack();
  };
  return (
    <nav className={d.crumb} aria-label="Breadcrumb">
      <Link
        to="/$service/movies"
        params={{ service: 'radarr' }}
        className={d.crumbLink}
        onClick={onClick}
      >
        <Icon size="sm" name="chevronLeft" />
        Movies
      </Link>
      {title ? (
        <>
          <span className={d.crumbSep} aria-hidden="true">
            /
          </span>
          <span className={d.crumbCurrent} aria-current="page">
            {title}
          </span>
        </>
      ) : null}
    </nav>
  );
}

const dateFmt = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric' });
const formatDate = (iso: string | null | undefined) => {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? undefined : dateFmt.format(t);
};

function Overview({ movie }: { movie: Movie }) {
  const profiles = useQualityProfiles();
  const profile = profiles.data?.find((p) => p.id === movie.qualityProfileId)?.name;
  const availability = AVAILABILITY.find((a) => a.value === movie.minimumAvailability)?.label;
  const overview = movie.overview?.trim();
  const r = movie.ratings;
  const ratings = [
    r?.imdb?.value ? { source: 'IMDb', value: r.imdb.value.toFixed(1) } : null,
    r?.tmdb?.value ? { source: 'TMDb', value: r.tmdb.value.toFixed(1) } : null,
    r?.rottenTomatoes?.value ? { source: 'RT', value: `${r.rottenTomatoes.value}%` } : null,
  ].filter((x) => x !== null);

  const detailItems: [string, ReactNode][] = [
    ['Path', movie.path ? <span className={d.mono}>{movie.path}</span> : null],
    [
      'Root folder',
      movie.rootFolderPath ? <span className={d.mono}>{movie.rootFolderPath}</span> : null,
    ],
    ['Quality profile', profile],
    ['Minimum availability', availability],
    ['Studio', movie.studio],
    ['Added', formatDate(movie.added)],
    ['Size on disk', movie.hasFile && movie.sizeOnDisk ? formatBytes(movie.sizeOnDisk) : 'No file'],
    [
      'Ratings',
      ratings.length ? (
        <span className={d.ratings}>
          {ratings.map((x) => (
            <span key={x.source}>
              <span className={d.ratingSource}>{x.source}</span>
              {x.value}
            </span>
          ))}
        </span>
      ) : null,
    ],
  ];
  const dates: [string, string | undefined][] = [
    ['In cinemas', formatDate(movie.inCinemas)],
    ['Digital', formatDate(movie.digitalRelease)],
    ['Physical', formatDate(movie.physicalRelease)],
  ];

  return (
    <div className={d.overviewGrid}>
      <div className={d.overviewMain}>
        {overview ? (
          <p className={d.overviewText} data-testid="movie-overview">
            {overview}
          </p>
        ) : null}
        <section aria-labelledby="movie-details-heading">
          <h2 id="movie-details-heading" className={d.sectionHeading}>
            Details
          </h2>
          <DescriptionList columns="single" labelPosition="start" className={d.details}>
            {detailItems.map(([label, value]) => (
              <DescriptionList.Item key={label} label={label}>
                {value ?? <span className={d.quiet}>—</span>}
              </DescriptionList.Item>
            ))}
          </DescriptionList>
        </section>
      </div>
      <section aria-labelledby="movie-dates-heading">
        <h2 id="movie-dates-heading" className={d.sectionHeading}>
          Release dates
        </h2>
        <DescriptionList columns="single" labelPosition="start" className={d.details}>
          {dates.map(([label, value]) => (
            <DescriptionList.Item key={label} label={label}>
              {value ?? <span className={d.quiet}>—</span>}
            </DescriptionList.Item>
          ))}
        </DescriptionList>
      </section>
    </div>
  );
}

/** Confirms a delete. Deleting isn't built in this phase, so confirming only says so. */
function DeleteDialog({
  title,
  open,
  onOpenChange,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <AlertDialog.Popup size="sm">
        <AlertDialog.Header>
          <AlertDialog.Title>Delete movie?</AlertDialog.Title>
        </AlertDialog.Header>
        <AlertDialog.Description>
          Deleting {title} from Radarr is coming in Phase 1. For now, nothing is removed and no
          files are touched.
        </AlertDialog.Description>
        <AlertDialog.Actions>
          <AlertDialog.Close>
            <Button autoFocus>Cancel</Button>
          </AlertDialog.Close>
          <AlertDialog.Close>
            <Button
              tone="danger"
              appearance="solid"
              onClick={() =>
                toast({
                  title: 'Coming in Phase 1',
                  description: 'Deleting movies isn’t built yet.',
                })
              }
            >
              Delete
            </Button>
          </AlertDialog.Close>
        </AlertDialog.Actions>
      </AlertDialog.Popup>
    </AlertDialog>
  );
}

function MovieDetailSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <div className={d.page} aria-busy="true">
      <Backdrop>
        <Crumbs onBack={onBack} />
      </Backdrop>
      <div className={d.hero}>
        <div className={d.poster}>
          <Skeleton className={d.posterSkeleton} />
        </div>
        <div className={d.titleBlock}>
          <Skeleton style={{ width: '40%', height: '26px' }} />
          <Skeleton style={{ width: '25%', height: '14px' }} />
          <Skeleton style={{ width: '15%', height: '14px' }} />
        </div>
      </div>
    </div>
  );
}

/** The in-shell "not found" for an id Radarr doesn't know (or one that isn't an id). */
export function MovieNotFound() {
  return (
    <div className={d.notFound}>
      <EmptyState
        headingLevel={1}
        title="Movie not found"
        description="Radarr has no movie with this id. It may have been deleted."
        action={
          <Button size="sm" href="/radarr/movies">
            Back to movies
          </Button>
        }
      />
    </div>
  );
}
