# UI Standards

Authoritative design, component, layout, and verification standard for all UI features, refactors, and fixes in UniPRNetwork. Every UI change and `/code-review` Standards pass is graded against this document.

Shared workspace terms (`Top Chrome`, `Contextual Rail`, `Bottom Dock`, `Canvas Overlay`, `Modal Dialog`, `Edit Mode`, `Simulation Mode`) are defined in [CONTEXT.md](../CONTEXT.md).

## 1. Visual Identity & Closed Token Scales

Preserve the **India dark** lab aesthetic defined in [tokens.css](../src/styles/tokens.css) and bridged to Tailwind CSS v4 / shadcn semantic tokens in [src/index.css](../src/index.css) (saffron primary/accent on near-black neutral surfaces, **Plus Jakarta Sans** for UI copy, **JetBrains Mono** for addresses, MACs, packet headers, and terminal output).

### Color & Mode Grammar

- **Single source of truth**: declare every palette and mode color in [tokens.css](../src/styles/tokens.css) (and [scene-tokens.ts](../src/styles/scene-tokens.ts) only for legacy Three.js code), then expose UI tokens to Tailwind utilities via `@theme inline` in [src/index.css](../src/index.css). Write zero literal `#hex`, `rgb()`, `rgba()`, `hsl()`, or `oklch()` values in feature stylesheets and zero arbitrary Tailwind color classes (`bg-[#...]`, `text-[#...]`, `border-[#...]`) in TSX.
- **Reserved color roles**:
  - **Saffron** (`--color-primary`, `--color-accent`, `--color-focus`, `--color-sim-*`): primary actions, active/selected states, keyboard focus, and `Simulation Mode`.
  - **Blue** (`--color-network-a*`): network-segment identity only.
  - **Semantic hues** (`--color-good*`, `--color-amber*`, `--color-error*`): success, warning, and error states only—never decoration. Always pair color with an icon and text.
- **Mode separation**: `Edit Mode` stays visually cool and neutral (`--color-field`, neutral chrome); `Simulation Mode` activates warm amber canvas illumination (`--color-sim-*`) and the playback row in `Top Chrome`. Preserve this distinction at a glance.

### Geometry — Governed Hybrid

Use only the closed token scales below. Arbitrary pixel values (such as `7px`, `14px`, `17px`), arbitrary Tailwind utilities (`rounded-[17px]`, `z-[27]`, `shadow-[...]`), and ad-hoc `z-index` numbers are forbidden.

| Scale | Closed tokens | Usage |
| --- | --- | --- |
| **Radius** | `--radius-xs: 3px` | Compact tags, micro-markers |
| | `--radius-sm: 4px` | Buttons, inputs, selects, menu items |
| | `--radius-md: 6px` | Inline sections, tabs, docked panels, property blocks |
| | `--radius-lg: 10px` (`--radius: 0.625rem`) | `Modal Dialog`, alerts, toasts, floating popovers, tour cards |
| | `9999px` | Circular dots and status indicators only |
| **Elevation** | `--shadow-none` | Flat bordered surfaces (default) |
| | `--shadow-popover` | Popovers, menus, floating canvas controls |
| | `--shadow-modal` | `Modal Dialog` |
| **Z-index** | `--z-canvas: 0` | React Flow canvas |
| | `--z-overlay: 10` | `Canvas Overlay` |
| | `--z-dock: 20` | `Bottom Dock` |
| | `--z-rail: 30` | `Contextual Rail` / mobile bottom sheet |
| | `--z-chrome: 40` | `Top Chrome` |
| | `--z-popover: 50` | Menus and popovers anchored to chrome |
| | `--z-toast: 60` | Non-blocking toasts (`<Toaster />`; `<dialog>` modals use the browser top-layer) |

### Icons & Canvas Visuals

- **Icons**: import every UI icon from **`lucide-react`** with uniform stroke and tokenized size (`16px` / `size-4` inline and controls, `18px–20px` primary headers/actions). Use zero hand-coded inline `<svg>` UI icons and zero emojis in interface copy or controls. (Custom SVGs are permitted only for the brand mark or network-topology symbols unavailable in Lucide.)
- **React Flow canvas**: preserve the current visual design of device nodes, port handles, cable edges, animated packets, and `NetworksCanvasOverlay` while centralizing their colors in `tokens.css` and aligning their radii to the closed scale.
- **Motion**: use tokenized durations (`--dur-short`, `--dur-medium`, `--dur-mode`) and easings (`--ease-out`, `--ease-in`, `--ease-in-out`). `tw-animate-css` utilities are allowed only for standard shadcn/Sonner transitions. Honor `@media (prefers-reduced-motion: reduce)` on every transition and animation.

## 2. Anti-Slop Craft Rules

Build a dense, calm engineering workbench—never a marketing page.

- **Flat structure over box-in-box**: separate groups with `1px solid var(--color-rule)` dividers and spacing instead of nesting bordered cards inside bordered cards.
- **Restrained surfaces**: use flat surfaces with `1px` borders by default; reserve blur, glow, and gradients strictly for `Simulation Mode` illumination and tokenized `--shadow-popover` / `--shadow-modal` elevation.
- **High-signal copy**: write concise, factual English labels and explanations. Omit filler subtitles, hype CTAs, decorative pills, and emojis.
- **Workbench density**: keep padding, headers, and vertical rhythm compact so maximum viewport area remains available for the topology canvas.
- **Zero one-off styles**: never invent a custom button, modal, alert, badge, input, or tab style inside a feature module.

## 3. Spatial Architecture & Navigation

### Five Allowed Workspace Surfaces

Every UI element must belong to one of the five canonical surfaces defined in [CONTEXT.md](../CONTEXT.md):

1. **`Top Chrome`**: single top band holding workspace menus and, in `Simulation Mode`, the playback row.
2. **`Contextual Rail`**: right-hand docked panel on `desktop` (`min(380px, 36vw)`), rendered as a bottom sheet on `compact` / `medium` viewports. Hosts `DeviceInspector`, `PacketInspector`, or `DeviceCatalog`—**mutually exclusive** (at most one active at a time).
3. **`Bottom Dock`**: collapsible `HostTerminals` panel and status strip. Resizes the canvas height rather than overlapping it.
4. **`Canvas Overlay`**: non-blocking topology annotations (`NetworksCanvasOverlay`, compact `EventSummary`, viewport controls). Must never cover interactive device nodes at the canvas center on mobile.
5. **`Modal Dialog`**: centered native `<dialog>` (`showModal()`) for discrete workflows (`PingComposer`, `SaveNetwork`, `SavedNetworks`, `ProtocolDetails`), always rendered through the shared `Dialog` primitive.

**Mobile exclusivity**: on `compact` and `medium` viewports (and short landscape `max-height: 500px`), at most **one** sheet or dock panel may be open at a time; opening another closes the active one so the canvas stays visible and usable.

### Panel Navigation Rule (Anti-Nesting)

- Allow **at most one level of tabs** inside a `Contextual Rail`.
- Never stack secondary sub-menu bars, jump-link bars, or nested tab strips inside a tab body. Structure content inside a tab with clean section headings, `1px` dividers, and disclosure rows only for repeated items (such as ports).
- When two inspection targets are simultaneously available (such as `Packet` and `Device`), integrate the target switcher into `PanelHeader` rather than stacking an extra bar above the rail.

### Canonical Breakpoints

Use only these three viewport regimes across stylesheets and Tailwind responsive prefixes (avoid ad-hoc `sm:`, `xl:`, or `2xl:` splits):

| Regime | Media query | Layout behavior |
| --- | --- | --- |
| `compact` | `@media (max-width: 47.99rem)` | Smartphone portrait; single active sheet/drawer, full-width controls |
| `medium` | `@media (min-width: 48rem) and (max-width: 59.99rem)` and `@media (max-height: 500px)` | Tablet / split viewport and short landscape phones; compact chrome, bottom-sheet rail |
| `desktop` | `@media (min-width: 60rem) and (min-height: 501px)` | Full workbench with docked right-hand `Contextual Rail` |

## 4. Feedback, Alerts, Warnings, and Errors

Route every user-facing message to exactly one of these four tiers:

| Tier | Primitive | When to use | Rules |
| --- | --- | --- | --- |
| **Field validation** | Inline `.field-error` beneath the input | Invalid form values (e.g. IPv4, prefix, device name) | Keep feedback attached to the offending control; never fire a toast or modal for per-field typing errors. |
| **Contextual / in-surface alert** | `Alert`, `AlertTitle`, `AlertDescription`, `AlertAction` from `@/components/ui/alert` | Persistent errors, warnings, or state explanations inside a `Modal Dialog`, `Contextual Rail`, or learning panel (such as `SaveNetwork`, `SavedNetworks`, `PingComposer`, `PrefixExplorer`, `WorkspaceTour`) | Use only closed CVA variants (`default \| info \| warning \| destructive \| success`). Pair with a 16px `lucide-react` icon (`InfoIcon`, `TriangleAlertIcon`, `OctagonXIcon`, `CircleCheckIcon`). `destructive` defaults to `role="alert"`; other variants default to `role="status"`. Use `AlertAction` for inline recovery actions. |
| **Workspace toast** | `toast` (`sonner`) via `<Toaster />` from `@/components/ui/sonner` | Non-blocking workspace-level issues (`state.issue`) and brief status confirmations (`state.notice`) | Mount `<Toaster />` once in `App.tsx` (`position="top-center"`, below `Top Chrome`, `visibleToasts={4}`, dark theme, Lucide icons). Route `input` issues to `toast.warning`, `network`/system issues to `toast.error` (deduplicated ID, `Dismiss` action dispatching `issue.clear`, description inside `<div role="alert">`), and notices to `toast.success`. Dismiss/suppress workspace toasts while any blocking `Modal Dialog` is open so feedback stays inside the open dialog. |
| **Blocking dialog** | `Modal Dialog` | Destructive or blocking actions requiring an explicit user decision | Reserve strictly for explicit user choices; never use a modal for transient notices or ordinary validation feedback. |

## 5. Component & CSS Architecture

### Primitives Layer (`src/components/ui/`)

Feature modules under `src/features/` compose UI from shared in-repo primitives in **`src/components/ui/`** (imported via `@/components/ui/*`), built on the approved stack: **Tailwind CSS v4** (`@tailwindcss/vite`), **shadcn/ui** (`base-nova` style backed by `@base-ui/react`), **`class-variance-authority`**, **`cn`** (`@/lib/utils`), **`sonner`**, **`tw-animate-css`**, and **`lucide-react`**.

- **Already shipped**: `Alert` (`alert.tsx`), `Button` (`button.tsx`), `Toaster` (`sonner.tsx`).
- **Target catalog to standardize in `src/components/ui/`**:
  - **Actions**: `Button`, `IconButton`, `SegmentedControl`
  - **Form**: `Field` (label, optional hint, inline error), `TextInput`, `Select`, `Switch`
  - **Surfaces & Structure**: `Dialog` (header, body, footer, Escape handling, focus return), `PanelHeader`, `Tabs` (single-level), `Section`, `PropertyRow`, `PopoverMenu`
  - **Feedback**: `Alert`, `Toaster` (`sonner`), `Badge` (informative/semantic only), `EmptyState`

### Styling & Extension Rules

- **Tailwind v4 without Preflight**: [src/index.css](../src/index.css) imports `tailwindcss/theme.css` and `tailwindcss/utilities.css` without Tailwind Preflight so new Tailwind/shadcn components coexist safely with legacy `src/styles/*.css`. Never add full `@import "tailwindcss";` (Preflight) while legacy stylesheets remain active.
- **Post-`shadcn add` adaptation**: components added via `shadcn` (`components.json`) become project-owned code. Before merging a newly added primitive, adapt it to these standards: closed radii (`--radius-xs..lg`), `>= 44px` touch targets, `>= 16px` mobile inputs, `--color-focus` rings, restrained borders/shadows, and `lucide-react` icons.
- **Compose, never duplicate**: never style base controls ad-hoc inside a feature. If a feature needs a missing primitive or variant, add it to `src/components/ui/` first and reuse it.
- **Where CSS lives**: build new feature UI with `@/components/ui/` primitives and token-backed Tailwind utilities (`cn()` + CVA variants). Reserve dedicated stylesheets in `src/styles/` for React Flow canvas styling, notification/surface state rules not cleanly expressible as utilities, and legacy files under the ratchet. Use inline `style={{}}` only for runtime-computed geometry or CSS custom properties (such as React Flow coordinates or Toaster offset variables).
- **New external UI libraries**: introducing any UI library outside the approved Tailwind v4 / shadcn (`@base-ui/react`) / Sonner / Lucide stack requires an accepted ADR in [docs/adr/](adr/).

### Legacy Ratchet Rule

Existing pre-standard stylesheets and components are migrated incrementally via a **ratchet**:
- Any new file must comply 100% with this standard on arrival.
- An automated Vitest guardrail test blocks hardcoded colors, radii, z-indexes, arbitrary Tailwind values, non-canonical breakpoints, and hand-coded UI `<svg>` outside an explicit legacy allowlist.
- Whenever a task refactors or fixes an allowlisted legacy file, bring that file into compliance and remove it from the allowlist.

## 6. Interaction & Accessibility Requirements

- **Canvas input**: dragging empty space pans; dragging a device moves it. Provide keyboard, touch, and single-pointer alternatives to hover, precision dragging, and multi-touch. Never hide essential actions behind hover.
- **Touch & mobile ergonomics**: interactive targets must be at least `44px` tall/wide on touch devices; text inputs must use `font-size >= 16px` on mobile to prevent iOS auto-zoom; respect `env(safe-area-inset-*)`.
- **Keyboard & focus**: preserve visible `:focus-visible` outlines (`--color-focus`), restore focus to the triggering control when closing dialogs/menus/rails, and block canvas shortcuts (`Backspace`, `Delete`, etc.) whenever focus is inside an input, textarea, select, contenteditable, or dialog.
- **Language**: write all interface text, labels, errors, tutorials, and explanations in clear English.

## 7. Mandatory Verification Gate

Every UI feature or fix must pass all items below before completion:

1. **Standards & static compliance**: zero hardcoded colors/radii/z-index values outside `tokens.css` and `src/index.css`, zero arbitrary Tailwind values for colors/radii/z-index/shadows in `.tsx`, only canonical breakpoints, `lucide-react` icons only, primitives composed from `@/components/ui/` (with post-`shadcn add` checks applied), no static inline `style={{}}`, and passing guardrail tests.
2. **Build & unit suite**: `bun run typecheck && bun run test && bun run build` pass with zero errors.
3. **Accessibility & interaction check**: keyboard navigation, focus return on close, shortcut protection inside inputs/dialogs, `>= 44px` touch targets, no hover-only actions, and `prefers-reduced-motion: reduce`.
4. **Browser viewport verification**: inspect the affected UI at desktop (`1440×900`) and mobile portrait (`390×844`), plus mobile landscape (`844×390`) whenever layout, chrome, or overlays change—confirming zero horizontal overflow, unobscured canvas center, and zero panel collisions.
5. **End-to-end tests**: run the relevant Playwright specs sequentially (`bun run test:e2e <spec>`), reporting any failures, warnings, skipped checks, or physical-device gaps separately.
