import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CANONICAL_MEDIA = new Set([
  "(pointer: coarse)",
  "(prefers-reduced-motion: reduce)",
  "(max-width: 47.99rem)",
  "(min-width: 48rem) and (max-width: 59.99rem)",
  "(max-height: 500px)",
  "(max-width: 59.99rem), (max-height: 500px)",
  "(min-width: 60rem) and (min-height: 501px)",
]);

function readRepoFile(relativePath: string) {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

describe("WorkspaceTour UI standards guardrails", () => {
  it("keeps WorkspaceTour.tsx free of hand-coded SVGs, static inline styles, and arbitrary Tailwind values", () => {
    const source = readRepoFile("src/features/learning/WorkspaceTour.tsx");
    expect(source).not.toMatch(/<svg[\s>]/i);
    expect(source).not.toMatch(/\bstyle=\{\{/);
    expect(source).not.toMatch(/\b(?:bg|text|border|rounded|z|shadow)-\[/);
  });

  it("keeps tour.css compliant with closed token scales, canonical breakpoints, and reduced motion", () => {
    const source = readRepoFile("src/styles/tour.css");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/\b(?:rgba?|hsla?|oklch)\s*\(/i);

    const zIndexMatches = [...source.matchAll(/\bz-index\s*:\s*([^;]+);/gi)];
    for (const match of zIndexMatches) {
      expect(match[1].trim()).toMatch(/^var\(--z-[a-z]+\)$/);
    }

    const mediaMatches = [...source.matchAll(/@media\s+([^{]+)\{/g)];
    let hasReducedMotion = false;
    for (const match of mediaMatches) {
      const query = match[1].trim().replace(/\s+/g, " ");
      if (query === "(prefers-reduced-motion: reduce)") hasReducedMotion = true;
      expect(
        CANONICAL_MEDIA.has(query),
        `tour.css uses non-canonical @media query: ${query}`,
      ).toBe(true);
    }
    expect(hasReducedMotion).toBe(true);
  });
});
