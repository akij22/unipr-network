# Performance verification

Run `bun run test:performance` separately from functional Playwright runs. The [configuration](../../playwright.performance.config.ts) uses one Chromium worker at 1280 × 800. The [benchmark](../../tests/e2e/performance.spec.ts) loads synthetic fanout networks of 10, 50, 100 and 250 devices. These are sample sizes, never product limits.

Each run writes per-size JSON to the ignored directory `docs/verification/measurements/`. Preserve any baseline you need before rerunning. Record the revision, hardware, OS, browser version, run conditions and repetitions alongside results. Compare equivalent fixtures and renderer versions. Old Three.js measurements cannot establish React Flow performance.

## Interpret the fields

- Compare viewport and playback frame rates separately from start, next, seek and cancel latency. Check the engine result and state reconstruction before accepting a visual optimization.
- Despite its name, `drawCallsPerFrame` counts added and removed DOM nodes per sampled frame using a mutation observer. It cannot measure GPU draw calls.
- `journalBytes` sums serialized event string lengths. It omits checkpoint and database overhead and does not establish IndexedDB disk usage.
- The engine loop includes delta reconstruction and assertions. Its duration includes that verification work.

No current baseline or hardware threshold is asserted here. Publish measured values with their context and limitations. Track phone runs separately in the [device matrix](device-matrix.md).
