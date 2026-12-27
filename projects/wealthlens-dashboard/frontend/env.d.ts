/// <reference types="vite/client" />

/**
 * Newest dataset last_updated date ("16 May 2026"), injected at build time
 * by the `define` blocks in vite.config.ts / vitest.config.ts (see
 * scripts/data-vintage.ts). Empty string when no vintage is known.
 */
declare const __WL_DATA_VINTAGE__: string

/** Latest month, coverage and access date of the Bank Rate series (scripts/boe-snapshot.ts). */
declare const __WL_BOE_SNAPSHOT__: import("./scripts/boe-snapshot").BoeSnapshot

/**
 * First 16 hex chars of the SHA-256 of public/observatory.js (LF-normalised, the
 * digest observatory.lock.json pins), injected at build time by vite.config.ts /
 * vitest.config.ts via scripts/observatory-version.mjs. Versions the adapter URL.
 */
declare const __WL_OBSERVATORY_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  /** Plausible Analytics domain — set to enable tracking (optional). */
  readonly VITE_PLAUSIBLE_DOMAIN?: string
  /** Buttondown list for the footer's sign-up form. Unset (default): no form, no address asked for. */
  readonly VITE_BUTTONDOWN_NEWSLETTER_ID?: string
  /** "on" loads the Pulseboard SDK in production builds; anything else keeps it off (default). */
  readonly VITE_PULSEBOARD?: string
  /** "on" shows working time-range controls on year-axis charts (#716); anything else hides them (default). */
  readonly VITE_CHART_RANGE_FILTER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
