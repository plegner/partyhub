/** Shared Tailwind class strings, so buttons, panels and chips look the same everywhere. */

import type { Vibe } from './types';

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export type ButtonVariant = 'default' | 'primary' | 'subtle' | 'danger' | 'selected';
export type ButtonSize = 'md' | 'sm';

// For React Aria buttons and links: states come from data attributes, so hover doesn't stick on touch screens.
const BUTTON_BASE =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border font-medium no-underline outline-none data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent data-disabled:cursor-default data-disabled:opacity-50';
const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  default: 'border-line bg-surface-2 text-white data-hovered:bg-surface-hover data-pressed:bg-surface-hover',
  primary: 'border-accent bg-accent text-ink data-hovered:bg-accent-strong data-pressed:bg-accent-strong',
  selected: 'border-accent bg-accent text-ink',
  subtle: 'border-transparent bg-transparent text-white data-hovered:bg-surface-hover data-pressed:bg-surface-hover',
  danger: 'border-danger bg-danger text-ink data-hovered:brightness-110',
};

export function button(variant: ButtonVariant = 'default', size: ButtonSize = 'md') {
  return cx(BUTTON_BASE, BUTTON_VARIANTS[variant], size === 'sm' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-2');
}

export const linkButton = 'cursor-pointer border-0 bg-transparent p-0 text-inherit underline outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent';

export const panel = 'my-4 rounded-xl border border-white/5 bg-surface p-4';
export const muted = 'text-white/65';
export const small = 'text-sm';
export const errorText = 'mt-2 text-danger';
export const successText = 'mt-2 text-success';
export const warningText = 'text-warning';

export const stack = 'flex flex-col gap-3';
export const inlineForm = 'flex flex-col items-stretch gap-2 md:flex-row md:items-center';
export const list = 'list-none [&>li]:flex [&>li]:items-center [&>li]:justify-between [&>li]:gap-3 [&>li]:border-b [&>li]:border-white/5 [&>li]:py-2 [&>li:last-child]:border-b-0';
export const chips = 'flex flex-wrap items-center gap-1.5';
export const friendPicker = 'grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2';

const CHIP_BASE = 'relative rounded-full border px-2.5 py-0.5 text-sm text-white no-underline';
export function chip({ vibe, active, interactive = true }: { vibe?: Vibe; active?: boolean; interactive?: boolean } = {}) {
  const coloured = vibe && (active || !interactive);
  return cx(
    CHIP_BASE,
    interactive ? 'cursor-pointer' : 'cursor-default',
    coloured ? VIBE_FILL[vibe] : interactive ? 'border-line bg-transparent' : 'border-line bg-white/5',
  );
}

/** Background + border colour per vibe (listed in full so Tailwind can see the class names). */
export const VIBE_FILL: Record<Vibe | 'none', string> = {
  mixed: 'border-vibe-mixed bg-vibe-mixed',
  queer: 'border-vibe-queer bg-vibe-queer',
  gay: 'border-vibe-gay bg-vibe-gay',
  festival: 'border-vibe-festival bg-vibe-festival',
  techno: 'border-vibe-techno bg-vibe-techno',
  trance: 'border-vibe-trance bg-vibe-trance',
  social: 'border-vibe-social bg-vibe-social',
  kinky: 'border-vibe-kinky bg-vibe-kinky',
  none: 'border-vibe-none bg-vibe-none',
};

/** CSS colour value per vibe, for the calendar chips' striped "maybe" pattern. */
export const VIBE_COLOR: Record<Vibe | 'none', string> = {
  mixed: 'var(--color-vibe-mixed)',
  queer: 'var(--color-vibe-queer)',
  gay: 'var(--color-vibe-gay)',
  festival: 'var(--color-vibe-festival)',
  techno: 'var(--color-vibe-techno)',
  trance: 'var(--color-vibe-trance)',
  social: 'var(--color-vibe-social)',
  kinky: 'var(--color-vibe-kinky)',
  none: 'var(--color-vibe-none)',
};
