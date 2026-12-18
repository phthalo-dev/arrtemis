import type { RadarrComponents } from '@arrtemis/arr-client';
import { http, HttpResponse } from 'msw';
import { fanartSvg, missingArtSvg, posterSvg } from '../art.js';
import { getScenario } from '../store.js';
import { servicesFor } from '../services.js';
import { pushEvent } from '../signalr.js';
import {
  defaultMediaManagement,
  generateLibrary,
  historyFor,
  qualityProfiles,
  rootFolders,
  tags,
  type Movie,
} from './library.js';

type S = RadarrComponents['schemas'];

let library: Movie[] | undefined;
let mediaManagement = defaultMediaManagement();
let commandId = 1000;

const movies = (): Movie[] => (library ??= generateLibrary(42));

/** Test hook: forget all mutations. */
export function resetRadarr(): void {
  library = undefined;
  mediaManagement = defaultMediaManagement();
}

const R = '/api/radarr/api/v3';

/** Same 502 the generic provider handlers return when Radarr isn't `ok` in this scenario. */
const down = () =>
  servicesFor(getScenario()).find((s) => s.name === 'radarr')?.state === 'ok'
    ? null
    : HttpResponse.json({ error: 'upstream_unreachable', service: 'radarr' }, { status: 502 });

const SVG = { 'content-type': 'image/svg+xml', 'cache-control': 'no-cache' };

export const radarrHandlers = [
  http.get('/api/radarr/MediaCover/:id/:file', ({ params }) => {
    const down502 = down();
    if (down502) return down502;
    const id = Number(params.id);
    const movie = movies().find((m) => m.id === id);
    const file = String(params.file);
    if (!movie || file.includes('missing')) return new HttpResponse(null, { status: 404 });
    if (file.startsWith('poster')) return new HttpResponse(posterSvg(movie), { headers: SVG });
    if (file.startsWith('fanart')) return new HttpResponse(fanartSvg(movie), { headers: SVG });
    return new HttpResponse(missingArtSvg(), { headers: SVG });
  }),

  http.get(`${R}/movie`, () => down() ?? HttpResponse.json(movies())),
  http.get(`${R}/movie/:id`, ({ params }) => {
    const gate = down();
    if (gate) return gate;
    const m = movies().find((x) => x.id === Number(params.id));
    return m ? HttpResponse.json(m) : HttpResponse.json({ message: 'NotFound' }, { status: 404 });
  }),
  http.put(`${R}/movie/:id`, async ({ params, request }) => {
    const gate = down();
    if (gate) return gate;
    const i = movies().findIndex((x) => x.id === Number(params.id));
    if (i < 0) return HttpResponse.json({ message: 'NotFound' }, { status: 404 });
    const body = (await request.clone().json()) as Movie;
    movies()[i] = { ...movies()[i]!, ...body, id: movies()[i]!.id };
    return HttpResponse.json(movies()[i]);
  }),

  http.get(`${R}/moviefile`, ({ request }) => {
    const gate = down();
    if (gate) return gate;
    const movieId = Number(new URL(request.url).searchParams.get('movieId'));
    const m = movies().find((x) => x.id === movieId);
    return HttpResponse.json(m?.movieFile ? [m.movieFile] : []);
  }),
  http.get(`${R}/history/movie`, ({ request }) => {
    const gate = down();
    if (gate) return gate;
    const movieId = Number(new URL(request.url).searchParams.get('movieId'));
    const m = movies().find((x) => x.id === movieId);
    return HttpResponse.json(m ? historyFor(m) : []);
  }),

  http.get(`${R}/qualityprofile`, () => down() ?? HttpResponse.json(qualityProfiles)),
  http.get(`${R}/tag`, () => down() ?? HttpResponse.json(tags)),
  http.get(`${R}/rootfolder`, () => down() ?? HttpResponse.json(rootFolders)),

  http.get(`${R}/config/mediamanagement`, () => down() ?? HttpResponse.json(mediaManagement)),
  // Radarr's real route is `PUT config/mediamanagement/{id}`; the bare path is kept too.
  ...[`${R}/config/mediamanagement`, `${R}/config/mediamanagement/:id`].map((path) =>
    http.put(path, async ({ request }) => {
      const gate = down();
      if (gate) return gate;
      mediaManagement = {
        ...mediaManagement,
        ...((await request.clone().json()) as S['MediaManagementConfigResource']),
      };
      return HttpResponse.json(mediaManagement);
    }),
  ),

  http.post(`${R}/command`, async ({ request }) => {
    const gate = down();
    if (gate) return gate;
    const body = (await request
      .clone()
      .json()
      .catch(() => ({}))) as { name?: string };
    const now = new Date().toISOString();
    setTimeout(() => pushEvent('radarr', { name: 'movie', body: { action: 'updated' } }), 1000);
    return HttpResponse.json(
      {
        id: commandId++,
        name: body.name ?? 'Unknown',
        commandName: body.name ?? 'Unknown',
        body,
        priority: 'normal',
        status: 'queued',
        queued: now,
        trigger: 'manual',
        sendUpdatesToClient: true,
        updateScheduledTask: true,
      } satisfies S['CommandResource'],
      { status: 201 },
    );
  }),
];
