# Design system

Academia should feel calm, precise and intelligent — closer to a well-made tool than a dashboard template. Hierarchy comes from typography, alignment and whitespace; colour is used sparingly and never as the only signal.

## Brand

- **Name:** Academia — **Tagline:** *Your academic life, intelligently organized.*
- **Symbol:** a classical arch (a doorway) whose opening is crossed by a single bar, forming an abstract "A". Built on a 24-unit grid; monochrome (`currentColor`). Source: `src/components/brand/logo.tsx`, `src/app/icon.svg`.
- **Wordmark:** "Academia" set in Instrument Serif.

## Colour tokens

Defined as CSS variables in `src/app/globals.css` and exposed to Tailwind (`bg-surface`, `text-muted-foreground`, …).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | `#F8F9FB` | `#101112` | App background |
| `surface` | `#FFFFFF` | `#17191C` | Cards, menus, inputs |
| `surface-2` | `#F1F3F5` | `#202226` | Hover, selected rows, secondary fills |
| `foreground` | `#171717` | `#F5F5F5` | Primary text |
| `muted-foreground` | `#696B70`* | `#A1A1AA` | Secondary text |
| `subtle-foreground` | `#6F7176`* | `#8E8E97` | Tertiary text, metadata |
| `border` | `#E5E7EB` | `#2B2D31` | Hairlines |
| `primary` | `#536B62` | `#91B4A3` | Primary actions, focus, progress |
| `secondary-accent` | `#8795B5` | `#A3AFCB` | Secondary data marks |
| `success` / `warning` / `danger` / `info` | `#356B4E` / `#7D5014` / `#A23D35` / `#44628A` | `#79B593` / `#D6A45C` / `#E0786E` / `#8FA9D1` | Status; always paired with text or an icon. Light values are dark enough for 4.5:1 text on their own 12% tints. |

\* **Deliberate deviation:** the palette's `#737373` secondary text measures 4.26:1 on `surface-2`, below WCAG AA. Secondary and tertiary text were darkened slightly so every text/background pair is ≥ 4.5:1. The axe tests enforce this.

**Accent colours** (user setting): sage (default), slate, clay, plum, ochre, ink — each has a light and a dark value, applied via `html[data-accent]`.

**Course colours:** ten muted hues (`src/lib/course-colors.ts`) — sage, slate, clay, ochre, plum, teal, stone, rose, moss, indigo. Shown as small marks next to the course name, never alone.

## Typography

| Role | Font | Notes |
| --- | --- | --- |
| Interface | Geist Sans | 13–14 px body; explicit sizes (`text-[13px]`) |
| Editorial accents | Instrument Serif | Logo, landing headline accents, principle words. Sparingly. |
| Data | Geist Mono | Course codes, times, statistics; with `tabular` (tabular numerals) |

Scale in use: 11 · 12 · 12.5 · 13 · 13.5 · 14 · 15 · 22 (page titles) · 24 (dashboard greeting) · 26–56 (marketing). Headings use negative tracking (`-0.02em` to `-0.035em`).

## Spacing, radius, elevation

- 4 px base grid (Tailwind spacing). Cards pad 16 px (12 px compact); page gutters 16 / 24 / 40 px.
- Radii: 6 px (small controls), 8 px (cards, inputs, buttons), 12 px (dialogs, marketing panels).
- Shadows are restrained: `shadow-xs` on cards, `shadow-lg` only on floating layers (menus, dialogs, palette).
- Prefer dividers and whitespace over nesting cards; lists are rows inside a single bordered container.

## Components

Primitives live in `src/components/ui/` (shadcn-style, built on Radix): Button (`primary`, `secondary`, `ghost`, `subtle`, `danger`, `danger-ghost`, `inverted`, `link`), Input/Textarea, Field (label + hint + accessible error), Select, Dialog, ConfirmDialog, Sheet, DropdownMenu, Popover, Tooltip, Tabs, Switch, Checkbox, Badge, Progress, Skeleton, Avatar, Kbd, EmptyState, PageHeader.

Patterns:

- **Widget frame:** 44 px header with a muted 12.5 px title and an optional right action; body below. No coloured headers.
- **Empty states:** icon in a bordered square, one-line title, one sentence, one action.
- **Planned features:** muted "Soon" label in navigation; `PlannedModule` page with phase badge and a "Hide from sidebar" action.
- **Destructive actions:** confirmation dialog stating exactly what is deleted; account deletion requires typing `DELETE`.
- **Density:** `html[data-density="compact"]` + the `compact:` Tailwind variant tighten widget padding and type.

### Phase 2 patterns

- **Stat strip:** a row of metrics separated by 1px hairlines (`gap-px` on a `bg-border` grid) rather than separate cards. Numbers in Geist Mono with tabular figures; textual values (grade letters, statuses) in Geist Sans.
- **Inline score entry:** borderless until hovered or focused; accepts points, fractions or percentages; Enter commits, Escape reverts.
- **Calendar items:** course colour as a 3px left rule over a 14% tint; text stays in `foreground` for contrast. Every interactive item is at least 24px tall (WCAG 2.2 target size). Cancelled and done items use strike-through plus screen-reader text, never opacity alone.
- **Status pickers** (attendance): segmented buttons with text labels and colour; colour is never the only signal.
- **Charts:** hand-drawn SVG for small, single-purpose charts (grade projection, weekly load), computed by the same domain functions as the numbers beside them. Recharts arrives with Analytics in Phase 6.

## Motion

- Durations 150–300 ms, `cubic-bezier(0.25, 1, 0.5, 1)`.
- Used for: dialogs/menus (fade + 3% scale), sidebar width, collapsible nav sections, onboarding step transitions, progress bars, drag-and-drop, the landing preview.
- `prefers-reduced-motion: reduce` disables transitions globally; motion components also check `useReducedMotion()`.

## Accessibility

- Visible 2 px focus ring on every interactive element; skip link to `#main`.
- Icon-only buttons have `aria-label`; triggers with visible text keep it as their accessible name.
- Radix provides focus management for dialogs and menus; the command palette and drag handles are keyboard operable.
- Touch targets ≥ 44 px on mobile navigation.
- Automated: axe (WCAG 2.0–2.2 A/AA) on landing, sign-in, overview, courses, course workspace and settings, desktop and mobile.
