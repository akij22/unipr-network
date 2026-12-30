import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const UI_TSX_FILES = [
  "src/components/ui/dialog.tsx",
  "src/components/ui/badge.tsx",
  "src/features/labs/LabLibrary.tsx",
  "src/features/labs/LabBrief.tsx",
  "src/features/labs/LabProgressNotice.tsx",
  "src/features/onboarding/EmptyCanvasStarter.tsx",
  "src/app/App.tsx",
];

const LAB_CSS_FILES = ["src/styles/labs.css"];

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

describe("Lab UI standards guardrails", () => {
  it("keeps Lab and touched UI TSX files free of hand-coded UI SVGs, static inline styles, and arbitrary Tailwind values", () => {
    for (const file of UI_TSX_FILES) {
      const source = readRepoFile(file);
      expect(source, `${file} must not contain hand-coded <svg>`).not.toMatch(/<svg[\s>]/i);
      expect(source, `${file} must not contain static style={{}}`).not.toMatch(/\bstyle=\{\{/);
      expect(
        source,
        `${file} must not contain arbitrary Tailwind color/radius/z-index/shadow classes`,
      ).not.toMatch(/\b(?:bg|text|border|rounded|z|shadow)-\[/);
    }

    const menuSource = readRepoFile("src/app/WorkspaceMenu.tsx");
    const svgMatches = menuSource.match(/<svg[\s>]/gi) ?? [];
    expect(
      svgMatches.length,
      "WorkspaceMenu.tsx may only contain the single BrandMark <svg>",
    ).toBe(1);
    expect(menuSource, "WorkspaceMenu.tsx must not contain static style={{}}").not.toMatch(
      /\bstyle=\{\{/,
    );
    expect(
      menuSource,
      "WorkspaceMenu.tsx must not contain arbitrary Tailwind color/radius/z-index/shadow classes",
    ).not.toMatch(/\b(?:bg|text|border|rounded|z|shadow)-\[/);
  });

  it("keeps labs.css free of hardcoded colors, ad-hoc z-index, and non-canonical breakpoints", () => {
    for (const file of LAB_CSS_FILES) {
      const source = readRepoFile(file);
      expect(source, `${file} must not contain hex colors`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source, `${file} must not contain rgb/rgba/hsl/oklch literals`).not.toMatch(
        /\b(?:rgba?|hsla?|oklch)\s*\(/i,
      );
      expect(source, `${file} must not declare ad-hoc z-index`).not.toMatch(/\bz-index\s*:/i);

      const mediaMatches = [...source.matchAll(/@media\s+([^{]+)\{/g)];
      for (const match of mediaMatches) {
        const query = match[1].trim().replace(/\s+/g, " ");
        expect(
          CANONICAL_MEDIA.has(query),
          `${file} uses non-canonical @media query: ${query}`,
        ).toBe(true);
      }
    }
  });
});
