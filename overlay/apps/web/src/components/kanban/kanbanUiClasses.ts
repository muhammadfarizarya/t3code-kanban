/**
 * Shared visual surface and control class tokens matching T3 Code's native design system.
 * Uses only semantic CSS variables and utilities present in both T3 Code v0.1.17 and v0.1.18.
 */

export const KANBAN_FOCUS_RING_CLASS =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export const KANBAN_COLUMN_CLASS =
  "flex min-h-0 min-w-0 w-full flex-col rounded-xl border border-border bg-muted/40 transition-[border-color,background-color]";

export const KANBAN_CARD_CLASS =
  "group relative rounded-lg border border-border bg-card not-dark:bg-clip-padding shadow-xs/5 transition-[background-color,border-color] duration-150";

export const KANBAN_FLOATING_SURFACE_CLASS =
  "dropdown-glass rounded-lg text-popover-foreground shadow-[0_16px_40px_-18px_rgb(0_0_0/55%)] dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/80%)]";

export const KANBAN_SELECT_CLASS =
  "rounded-[var(--control-radius)] border border-input bg-background not-dark:bg-clip-padding text-foreground shadow-xs/5 outline-none transition-[background-color,border-color,box-shadow] hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32 dark:hover:bg-input/56";

export const KANBAN_SEGMENTED_TRACK_CLASS =
  "inline-flex items-center gap-0.5 rounded-lg bg-input/40 p-0.5";

export const KANBAN_SEGMENTED_ITEM_CLASS =
  "inline-flex items-center justify-center gap-1 rounded-[calc(var(--control-radius)-2px)] px-2 py-0.5 text-xs font-medium outline-none transition-[background-color,color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Explicit sm: overrides are required because T3 Code's Toggle base sets sm:text-sm (14px). */
export const KANBAN_TOGGLE_MD_CLASS =
  "h-6 gap-1.5 px-2.5 text-xs sm:text-xs [&_svg:not([class*='size-'])]:size-3.5 sm:[&_svg:not([class*='size-'])]:size-3.5";

export const KANBAN_TOGGLE_SM_CLASS =
  "h-5.5 gap-1 px-2 text-2xs sm:text-2xs [&_svg:not([class*='size-'])]:size-3 sm:[&_svg:not([class*='size-'])]:size-3";

export const KANBAN_TOGGLE_XS_CLASS =
  "h-5 gap-1 px-1.5 text-[10px] sm:text-[10px] [&_svg:not([class*='size-'])]:size-2.5 sm:[&_svg:not([class*='size-'])]:size-2.5";
