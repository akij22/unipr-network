# Standardize UI on `src/components/ui/` (Tailwind CSS v4 + shadcn/ui + Sonner), closed CSS tokens, and a five-surface workspace model

We establish [docs/ui-standards.md](../ui-standards.md) as the single authoritative UI standard for UniPRNetwork, replacing the external `hallmark` and `ui-ux-pro-max` skills in [AGENTS.md](../../AGENTS.md). All future UI features and refactors compose from project-owned primitives in `src/components/ui/` (`@/components/ui/*`) built with Tailwind CSS v4 (loaded without Preflight in [src/index.css](../../src/index.css) to coexist with legacy stylesheets), shadcn/ui (`base-nova` style on `@base-ui/react`, `class-variance-authority`, `cn`, and `tw-animate-css`), Sonner for workspace toasts, and `lucide-react` exclusively for UI icons. All tokens remain anchored to the India dark palette in [src/styles/tokens.css](../../src/styles/tokens.css) with closed scales (four governed radii, elevation, z-index, and three canonical breakpoints), and UI elements live strictly inside five workspace surfaces (`Top Chrome`, `Contextual Rail`, `Bottom Dock`, `Canvas Overlay`, `Modal Dialog`) with at most one tab level per rail. Existing non-compliant files migrate incrementally behind a ratchet allowlist enforced by an automated Vitest guardrail test.

## Considered Options

- **Keep `hallmark` and `ui-ux-pro-max` as design authorities**: rejected because generic external design prompts produced feature-by-feature visual drift, arbitrary radii and hardcoded colors, hand-coded SVGs, and dated/AI-slop component styling.
- **Hand-rolled pure CSS primitives with zero UI libraries**: rejected after implementing modern alert/toast feedback showed that shadcn/ui on `@base-ui/react` plus Sonner provides accessible headless primitives and consistent CVA variants while remaining owned in-repo and mapping natively onto the India dark tweakcn tokens.
- **Big-bang Tailwind Preflight rewrite of all legacy stylesheets**: rejected to avoid breaking the existing React Flow canvas and workspace styles; loading Tailwind v4 theme + utilities without Preflight allows incremental migration under the ratchet.

## Consequences

- Agents read one concise project-owned standard before UI work and `/code-review` grades UI diffs directly against it.
- Components added with `shadcn` must be adapted before merge to honor closed radii, `>= 44px` touch targets, `>= 16px` mobile inputs, and restrained dark-lab surfaces.
- Workspace feedback is unified across four explicit tiers: inline field errors, `@/components/ui/alert` for in-surface/dialog alerts, `sonner` (`<Toaster />`) for non-blocking workspace issues/notices (suppressed while blocking dialogs are open), and `Modal Dialog` strictly for explicit user decisions.
- Legacy CSS files remain temporarily listed in a ratchet allowlist until cleaned up; touching an allowlisted file during a UI fix requires migrating it to the closed token scales and removing it from the allowlist.
