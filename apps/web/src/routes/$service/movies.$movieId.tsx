import { createFileRoute, notFound } from '@tanstack/react-router';
import { Text } from '@var-ui/react';
import { useMovie } from '../../radarr/queries.js';
import { page, pageTitle } from '../../styles/app.js';

/** Placeholder so the movie list can link here with honest types; Task 4 builds the page. */
export const Route = createFileRoute('/$service/movies/$movieId')({
  beforeLoad: ({ context, params }) => {
    if (context.service !== 'radarr' || !/^\d+$/.test(params.movieId)) throw notFound();
  },
  component: MoviePlaceholder,
});

function MoviePlaceholder() {
  const { movieId } = Route.useParams();
  const { data } = useMovie(Number(movieId));
  return (
    <div className={page}>
      <h1 className={pageTitle}>{data?.title ?? 'Movie'}</h1>
      <Text size="sm" tone="secondary">
        Coming soon
      </Text>
    </div>
  );
}
