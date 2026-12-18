import { Skeleton } from '@var-ui/react';
import { useState } from 'react';
import * as s from './styles.js';

/** A lazy poster with a skeleton while loading; a missing or broken image becomes a title card. */
export function Poster({
  src,
  title,
  aspect = '2/3',
}: {
  src?: string | undefined;
  title: string;
  aspect?: '2/3' | '16/9';
}) {
  // Keyed by src so the load state resets whenever the image changes.
  return <PosterInner key={src ?? ''} src={src} title={title} aspect={aspect} />;
}

function PosterInner({
  src,
  title,
  aspect,
}: {
  src?: string | undefined;
  title: string;
  aspect: '2/3' | '16/9';
}) {
  const [state, setState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const showFallback = !src || state === 'error';
  return (
    <div className={s.posterFrame} style={{ aspectRatio: aspect }}>
      {showFallback ? (
        <div className={s.posterFallback}>
          <span className={s.posterFallbackText}>{title}</span>
        </div>
      ) : (
        <>
          {state === 'loading' && <Skeleton className={s.posterSkeleton} />}
          <img
            className={s.posterImg}
            src={src}
            alt={title}
            loading="lazy"
            decoding="async"
            onLoad={() => setState('loaded')}
            onError={() => setState('error')}
          />
        </>
      )}
    </div>
  );
}
