# Verification guide

Read [package.json](package.json) before running checks. Use the pinned Bun version and the Node runtime described in the [README](README.md). For a clean installation use `bun install --frozen-lockfile`. Install missing browser binaries with `bun run playwright install chromium firefox webkit`.

## Choose checks by change

| Scope | Checks |
| --- | --- |
| Documentation only | Resolve changed Markdown links from each file, check that targets are tracked or visible to Git, compare commands with package scripts and run `git diff --check`. |
| Application or library code | Run `bun run test` and `bun run typecheck`. Run `bun run build` for application, worker, dependency or bundling changes. |
| Protocols, history or storage | Add deterministic regression cases and exercise affected [acceptance scenarios](docs/verification/acceptance.md) through the browser where observable. |
| UI, input, accessibility or browser APIs | Run affected Playwright specs and manual checks on relevant [devices and engines](docs/verification/device-matrix.md). Use `bun run test:e2e` for full functional coverage. |
| Rendering cost, throughput or history scale | Run the separate [performance suite](docs/verification/performance.md). |

Use `bun run test` for Vitest. The built-in Bun test runner is different. No lint script is configured. Check [domain compilation](tsconfig.domain.json) still excludes browser globals and inspect imports for UI dependencies. Type checking alone cannot prove determinism.

## Browser runs

Run Playwright commands one at a time. Both suites clean the same results directory. The [functional config](playwright.config.ts) can reuse an existing server on port 5173. Confirm it serves this checkout before trusting results, especially across worktrees.

For a focused run, for example, use `bun run test:e2e --project=chromium tests/e2e/ping.spec.ts`. If an engine cannot start, record the launch failure and run available projects separately. Report selected projects and specs, failed or skipped cases, warnings and remaining manual coverage. Never count a subset as a full pass.
