import { designTokens } from '@var-ui/core';
import { useEffect, useState } from 'react';

const SAMPLE_W = 12;
const SAMPLE_H = 18;
/** Below this chroma (0–255 RGB spread) a poster reads as grey: keep the theme accent. */
const MIN_CHROMA = 48;

/**
 * A tint taken from a poster, as a CSS colour for `--movie-accent`. It loads the (cached) poster
 * once, samples it on a tiny canvas and averages its most colourful pixels. The result is mixed
 * with the theme's primary text colour, so it lifts in the dark theme and deepens in the light
 * one. `undefined` until it is ready, for grey posters, and whenever the canvas is unreadable
 * (a cross-origin image taints it).
 */
export function usePosterAccent(src: string | undefined): string | undefined {
  const [state, setState] = useState<{ src: string; accent: string | undefined }>();
  useEffect(() => {
    if (!src) return;
    let live = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (live) setState({ src, accent: sample(img) });
    };
    img.src = src;
    return () => {
      live = false;
      img.onload = null;
    };
  }, [src]);
  return src && state?.src === src ? state.accent : undefined;
}

function sample(img: HTMLImageElement): string | undefined {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
    // Throws a SecurityError when the image tainted the canvas.
    const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    const px: { rgb: [number, number, number]; chroma: number }[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const rgb: [number, number, number] = [data[i]!, data[i + 1]!, data[i + 2]!];
      if (data[i + 3]! < 128) continue;
      px.push({ rgb, chroma: Math.max(...rgb) - Math.min(...rgb) });
    }
    // The most colourful quarter carries the poster's hue; the rest is mostly shadow and text.
    px.sort((a, b) => b.chroma - a.chroma);
    const top = px.slice(0, Math.max(1, Math.floor(px.length / 4)));
    if (!top.length || top[0]!.chroma < MIN_CHROMA) return undefined;
    const avg = [0, 1, 2].map((c) =>
      Math.round(top.reduce((s, p) => s + p.rgb[c]!, 0) / top.length),
    );
    return `color-mix(in oklab, rgb(${avg.join(' ')}) 72%, ${designTokens.color.text.primary})`;
  } catch {
    return undefined;
  }
}
