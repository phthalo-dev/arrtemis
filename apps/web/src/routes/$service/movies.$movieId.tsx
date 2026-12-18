import {
  createFileRoute,
  notFound,
  useNavigate,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { useCallback } from 'react';
import { openedFromMovieList, setListReturnFocus } from '../../radarr/movieView.js';
import { MOVIE_TABS, MovieDetail, MovieNotFound, type MovieTab } from '../../radarr/MovieDetail.js';

export interface MovieDetailSearch {
  /** Omitted for the default, Overview. */
  tab?: Exclude<MovieTab, 'overview'>;
}

export const Route = createFileRoute('/$service/movies/$movieId')({
  validateSearch: (search: Record<string, unknown>): MovieDetailSearch => {
    const tab = search.tab;
    return MOVIE_TABS.includes(tab as MovieTab) && tab !== 'overview'
      ? { tab: tab as MovieDetailSearch['tab'] }
      : {};
  },
  beforeLoad: ({ context, params }) => {
    if (context.service !== 'radarr' || !/^\d+$/.test(params.movieId)) throw notFound();
  },
  // A bad id stays inside the shell, like an id Radarr doesn't know.
  notFoundComponent: MovieNotFound,
  component: MoviePage,
});

function MoviePage() {
  const { movieId } = Route.useParams();
  const { tab = 'overview' } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const fromList = useRouterState({ select: (s) => openedFromMovieList(s.location.state) });

  const onTabChange = useCallback(
    (next: MovieTab) =>
      void navigate({
        search: next === 'overview' ? {} : { tab: next },
        replace: true,
        // Keep the history entry's state: it remembers that the list opened this page.
        state: true,
      }),
    [navigate],
  );

  // Opened from the list, the previous entry IS that list (with its view, sort and filters), so
  // going back restores it exactly, scroll included, and focus returns to this movie's row.
  // Opened any other way: the bare list.
  const onBack = useCallback(() => {
    if (fromList && router.history.canGoBack()) {
      setListReturnFocus(movieId);
      router.history.back();
    } else void navigate({ to: '/$service/movies', params: { service: 'radarr' } });
  }, [fromList, movieId, navigate, router]);

  return (
    <MovieDetail movieId={Number(movieId)} tab={tab} onTabChange={onTabChange} onBack={onBack} />
  );
}
