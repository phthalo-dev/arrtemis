import type { ReactNode } from 'react';

/**
 * A few glyphs Var UI's icon registry lacks (filter, plus, list, grid, view options, edit, delete, play, pause), drawn on
 * the same 16px grid with a 1.5 stroke in `currentColor`. Pass them as an `icon` node.
 */
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const FilterIcon = () => (
  <Glyph>
    <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
  </Glyph>
);

export const PlusIcon = () => (
  <Glyph>
    <path d="M8 3v10M3 8h10" />
  </Glyph>
);

export const ListIcon = () => (
  <Glyph>
    <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
  </Glyph>
);

export const GridIcon = () => (
  <Glyph>
    <rect x="2.5" y="2.5" width="4.25" height="4.25" rx="1" />
    <rect x="9.25" y="2.5" width="4.25" height="4.25" rx="1" />
    <rect x="2.5" y="9.25" width="4.25" height="4.25" rx="1" />
    <rect x="9.25" y="9.25" width="4.25" height="4.25" rx="1" />
  </Glyph>
);

export const SlidersIcon = () => (
  <Glyph>
    <path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6" />
    <circle cx="10" cy="5" r="1.5" />
    <circle cx="6" cy="11" r="1.5" />
  </Glyph>
);

export const SortIcon = () => (
  <Glyph>
    <path d="M5 3v10M2.5 10.5 5 13l2.5-2.5M11 13V3M8.5 5.5 11 3l2.5 2.5" />
  </Glyph>
);

export const PencilIcon = () => (
  <Glyph>
    <path d="M10.5 3.5l2 2L6 12H4v-2l6.5-6.5zM9 5l2 2" />
  </Glyph>
);

export const TrashIcon = () => (
  <Glyph>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
  </Glyph>
);

export const PlayIcon = () => (
  <Glyph>
    <path d="M5 3.5v9l7-4.5-7-4.5z" />
  </Glyph>
);

export const PauseIcon = () => (
  <Glyph>
    <path d="M5.5 3.5v9M10.5 3.5v9" />
  </Glyph>
);
