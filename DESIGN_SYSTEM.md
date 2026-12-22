# Tempo — Design System

## 1. Aesthetic Direction

Tempo blends three design influences:

1. **Cozy Minimalism** — Warm, calm surfaces, generous negative space, tactile contrast, zero corporate clutter.
2. **Editorial Design** — Strong typographic scale (`Plus Jakarta Sans` headings + `Inter` body), intentional asymmetry on the Today dashboard, tabular numerals (`tabular-nums`) for every timestamp and metric.
3. **Expressive Game-UI Polish** — Inspired by the responsiveness and character of *Persona 3 Reload* and *Persona 5 Royal* menus (without copying assets): crisp architectural hairlines, angled accent indicator ticks, spring-driven `layoutId` active navigation markers, smooth contextual slide-over panels, and gratifying completion states.

## 2. Color Themes & Tokens

All colors are defined as semantic CSS variables in `src/styles/themes.css` and mapped to Tailwind v4 tokens in `src/styles/index.css`.

### Default: Matcha
| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#F6F5ED` | Primary warm parchment canvas |
| `--sidebar` | `#E5E9DD` | Soft sage navigation surface |
| `--surface` | `#FFFFFF` | Elevated cards, inspector, timeline blocks |
| `--surface-subtle` | `#EEF0E6` | Hover rows, inactive wells, collapsed bands |
| `--ink` | `#354237` | Primary text (deep forest green) |
| `--muted` | `#5A6657` | Secondary text (adjusted for >= 4.8:1 AA contrast on Matcha) |
| `--subtle` | `#7E897A` | Decorative hairlines, subtle icons, borders |
| `--border` | `rgba(53, 66, 55, 0.12)` | Crisp architectural divider |
| `--accent` | `#728E6B` | Primary interactive accent |
| `--accent-strong` | `#4F6B49` | High-contrast accent text & active states |

### Additional Built-in Themes
- **Midnight** — Dark blue-gray canvas (`#11161F`), cool elevated slate (`#1C2535`), crisp ice ink (`#E6ECF5`), sky accent (`#6E9EF2`).
- **Paper** — Warm cream (`#FAF6EF`), archival sand sidebar (`#EFE8DC`), espresso ink (`#332B23`), terracotta accent (`#B06D43`).
- **Ocean** — Muted coastal mist (`#F0F5F7`), seafoam rail (`#DFEAEE`), deep slate-teal ink (`#1F3640`), marine accent (`#3E7E94`).
- **Lavender** — Soft mist violet (`#F6F4FA`), heather sidebar (`#EAE5F4`), plum ink (`#322B42`), muted iris accent (`#7E68AF`).

Custom user accent overrides write `--accent` directly on `document.documentElement`; soft tints and focus rings derive dynamically via `color-mix()`.

## 3. Typography

- **Display / Headings**: `Plus Jakarta Sans` (weights 500, 600, 700, 800), tight tracking (`-0.025em` on page titles).
- **Body / UI**: `Inter` (weights 400, 500, 600, 700).
- **Numerals**: `.tabular-nums` applied consistently to clock times, durations, dates, budgets, and progress counters.
- **Font Scale**: User-configurable `small` (0.9375×), `default` (1×), or `large` (1.0625×).

## 4. Visual Language for Scheduling Types

Every scheduling type is recognizable at a glance without reading metadata:

| Scheduling Type | Visual Treatment | Behavior |
| --- | --- | --- |
| **Fixed** | Solid tinted fill, solid 3px left accent bar, `Lock` icon | Requires confirmation before drag-rescheduling |
| **Flexible** | Elevated surface, dashed border, subtle `GripVertical` handle | Freely draggable & resizable |
| **Time Window** | Soft bracketed region showing `[earliest – latest]` bounds | Highlights permissible window |
| **Deadline** | Crisp `Flag` pin marker with deadline line | Never consumes arbitrary blocked hours |
| **Frequency-based** | Compact calm dot progress indicator (`2 / 3 this week`) | No streak guilt |
| **Tentative** | Outlined card with subtle diagonal hatch pattern | Optionally blocks availability |
| **Completed** | Subdued opacity, check circle, gentle strikethrough | Updates linked activity progress |

## 5. Density, Layout & Motion

- **Information Density**: `comfortable` (default) vs `compact` controlled via `[data-density]` CSS spacing variables.
- **Motion**: Powered by `motion` wrapped in `<MotionConfig reducedMotion={...}>`.
  - Sidebar active indicator uses spring `layoutId`.
  - Right inspector slides smoothly on desktop; becomes a touch-friendly bottom sheet on mobile.
  - All animations respect both the OS `prefers-reduced-motion` media query and the in-app Reduced Motion setting.
- **Accessibility**: Semantic HTML landmarks, keyboard focus rings (`2px solid var(--accent)`), ARIA roles on dialogs/tabs/switches, high-contrast muted text tokens, accessible text + color workload badges (`Open`, `Light`, `Moderate`, `Busy`) in Capacity Month view, keyboard-accessible scheduling alternatives to drag-and-drop in Plan My Week, and `Esc` / `Ctrl+K` / `G + key` keyboard navigation (`G W` Plan Week, `G A` Academic Hub).

## 6. Tempo 2.0 Navigation Grouping

Desktop sidebar items are grouped into 3 restrained sections above Life Spaces:
- **Plan**: `Today` (`G T`), `Plan Week` (`G W`), `Calendar` (`G C`), `Inbox` (`G I`)
- **Organize**: `Projects` (`G P`), `Academic` (`G A`), `Routines` (`G R`)
- **Space**: `Insights` (`G N`), `Connections` (`G X`), `Settings` (`G S`)

Mobile keeps a 5-slot bottom bar (`Today`, `Calendar`, `Inbox`, `Projects`, `More`) plus floating Quick Capture FAB, exposing `Plan Week`, `Academic Hub`, `Routines`, `Insights`, `Connections`, `Settings`, `Guide & Tour`, and Life Space filters in the `More` bottom sheet.
