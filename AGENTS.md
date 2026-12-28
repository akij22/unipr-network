# UniPRNetwork — Agent Instructions

## Project direction

UniPRNetwork is a browser-based networking lab. Learners build an Ethernet and IPv4 topology, run a ping or explicitly request DHCP, then inspect packets, device state and explanations at each step. Favor observable cause and effect over visual spectacle or commercial-device emulation.

- Read the relevant implementation, tests and references before changing behavior. Treat prototypes, historical plans and unused types as context. Keep features, dependencies and abstractions within the requested scope.
- Keep simulations inside the browser. A simulated ping or terminal command must never contact a real host or invoke a system command. The lab requires no simulation server or account.

## Web platform

- Use strict TypeScript, React, Vite, React Flow, Tailwind CSS v4, and shadcn/ui (`src/components/ui/`) for the active workspace. Legacy Three.js components remain in the tree. Trace the mounted component before changing the canvas.
- Inspect [package.json](package.json) before running scripts. Use its pinned Bun version, `bun install --frozen-lockfile` and `bun run <script>`. Keep `bun.lock` as the sole lockfile. Keep Node available for Vite, Vitest and Playwright.
- Support desktop and smartphone browsers. Check secure-context requirements, storage availability and input methods on the affected browsers. A responsive viewport alone cannot establish phone support.

## Where to look

| When changing | Read first |
| --- | --- |
| Product scope, supported protocols or simplifications | [Lab guide and modeling boundaries](README.md), [simulation tests](src/simulation/) |
| Addressing, topology or configuration validation | [Domain](src/domain/), [domain compiler boundary](tsconfig.domain.json) |
| Protocol execution, time or state deltas | [Engine](src/simulation/engine.ts), [scheduler](src/simulation/scheduler.ts), [state](src/simulation/state.ts) |
| Worker messages, cancellation or navigation | [Client](src/runtime/client.ts), [messages](src/runtime/messages.ts), [session](src/runtime/session.ts), [history](src/runtime/history.ts) |
| Saving, reopening or journal cleanup | [Documents](src/storage/documents.ts), [decoder](src/storage/decode.ts), [journal](src/storage/journal.ts) |
| Workspace, UI components, canvas, gestures or theme | [UI standards](docs/ui-standards.md), [App](src/app/App.tsx), [NetworkFlow](src/features/scene/flow/NetworkFlow.tsx), [connections](docs/verification/drag-connections.md), [theme](docs/verification/india-theme.md) |
| Playback, packet inspection, tutorials or copy | [Simulation UI](src/features/simulation/), [learning UI](src/features/learning/), [content](src/content/) |
| Checks, browser support or scale | [Testing](testing.md), [acceptance](docs/verification/acceptance.md), [device matrix](docs/verification/device-matrix.md), [performance](docs/verification/performance.md) |

## Non-negotiables

- Keep domain models and protocol rules serializable and independent of React, Three.js and the DOM. Use typed discriminated unions for packets, events and errors. Keep runtime validation at trust boundaries.
- The worker is the sole writer of live simulation state. Generate events progressively in bounded batches using deterministic virtual time. Rendering, animation speed and background tab throttling must never decide protocol outcomes.
- Match worker responses by request ID, configuration revision and operation ID. Reject stale results after asynchronous work. Keep worker communication and reversible history in `src/runtime/`.
- Previous and seek restore complete state without rerunning protocols. The canvas, tables, packet details, terminal observations and explanations must agree at the observed step. Start new operations only at the latest generated state.
- Preserve the following state transitions. Test both what changes and what survives.

| Action | Required result |
| --- | --- |
| Cancel an active operation | Restore its starting state, including earlier learned entries. |
| Reset network | Clear trace and learned state while keeping the configured topology. |
| Apply a network change, including cabling | Clear trace and learned state, retain the canvas view. Invalid edits leave the last valid network active. |
| Move or rename a device, pan or zoom | Preserve simulation state and history. |
| Open a saved network | Restore configuration and layout with a clean simulation. Restore the saved viewport or fit older documents. |

## Storage and privacy

- Keep versioned named documents separate from temporary IndexedDB journals. Validate persisted values at runtime. Never silently overwrite a save, treat corruption as an empty network or claim success before a write completes.
- Respect Web Locks during cleanup. Never delete another tab's active history. Browser data is local to the origin and profile. Do not promise synchronization or recovery after site data is cleared.
- Use synthetic networks in tests and shared evidence. Keep user topology, terminal input and saved documents out of generic diagnostics.

## UI and learning experience

- Before any UI implementation, styling, layout, component, or visual fix, read [UI standards](docs/ui-standards.md). It is the sole UI authority for tokens, surfaces, `src/components/ui/` primitives, feedback tiers, anti-patterns, and verification. Preserve the dark lab, closed token scales, and React Flow interaction model.
- Dragging empty space pans. Dragging a device moves it. Preserve keyboard, touch and single-pointer alternatives to hover, precision dragging and multi-touch. Keep controls reachable beside a useful network view. Protect field editing and dialogs from canvas shortcuts.
- Write interface text, errors, tutorials and explanations in English. Explain the protocols actually involved, their decisions and any modeling simplifications. Pair status colors with text or another accessible cue.
- Show modeled failures through simulation events. Keep invalid input, unsupported behavior and resource failures distinct. Explain what failed, why when known, what remains intact and how to recover. Use inline feedback or contextual alerts where possible. Keep technical details available for debugging without exposing exceptions, stacks or cryptic codes.
- Base performance decisions on measurements. Avoid fixed device-count limits. Preserve protocol results and inspection when reducing visual detail.

## Before finishing

- Follow [testing.md](testing.md) for change-scoped checks. Run Vitest with `bun run test`. Run Playwright invocations sequentially because they clean the same output directory. Report failures, warnings, skipped checks and physical-device gaps separately.
- For modeled behavior changes, align results, explanations and regression tests. Describe intentional differences. Update affected specifications or verification notes with significant changes. Reserve this guide for durable boundaries and verified workflows.

## Agent orchestration

- Choose an execution pattern from the [workflow catalog](docs/orchestration.md). Workflow names describe tasks unless the environment provides a command definition.
- Before delegation read the [persona and model settings](docs/agent-personas.md) and [delegation protocol](docs/delegation-protocol.md). Preserve the user's provider and effort choices. Sol owns coordination, integration and final verification.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues on `akij22/unipr-network` (via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`CONTEXT.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
