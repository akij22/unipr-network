# Web lab acceptance checks

Use these scenarios to choose regression checks. Record actual runs with the date, revision, browser or device, inputs, outcome and any gaps. The scenarios themselves describe expected behavior.

| Exercise | What to verify | Related tests |
| --- | --- | --- |
| Build and edit | Place two hosts, connect them, move one and try an invalid address. Check that the cable follows and the last valid address survives. | [Connections](../../tests/e2e/connections.spec.ts), [editor](../../tests/e2e/editor.spec.ts) |
| Trace a ping | Use two hosts on the same subnet with empty caches. Follow ARP and ICMP, then seek backward and forward. Compare packets, tables, captions and explanations at the same event. Try starting from the past. | [Ping](../../tests/e2e/ping.spec.ts), [history](../../src/runtime/history.test.ts) |
| Distinguish failures | Try a valid but unanswered destination and a malformed address. Only the former should produce simulated traffic. Check that resource failures offer recovery without inventing a network result. | [Engine](../../src/simulation/engine.test.ts), [recovery](../../tests/e2e/recovery.spec.ts) |
| Preserve state | After learning entries, cancel a second operation. Compare the restored state with the first result. Move a node, then change a cable and check the different effects on history. Exercise Reset separately. | [Session](../../src/runtime/session.test.ts), [history and storage](../../tests/e2e/history-storage.spec.ts) |
| Inspect services | Start DHCP explicitly and inspect the assigned address across steps. For ICMP PAT, compare identifiers before and after translation and on the reply. | [DHCP](../../tests/e2e/dhcp.spec.ts), [NAT](../../tests/e2e/nat.spec.ts) |
| Reopen a save | Save after a simulation, reopen and check layout and clean state. Check malformed documents and failed writes separately. | [Saves](../../tests/e2e/saves.spec.ts), [documents](../../src/storage/documents.test.ts) |

For a cross-tab regression, keep a trace active in one tab while opening the same origin in another. Return to the first tab and seek beyond the in-memory cache. Check for missing history. Repeat playback after backgrounding the tab and compare event order and final state rather than elapsed wall time.

Historical evidence for [cable editing and keyboard deletion](drag-connections.md) and [theme checks](india-theme.md) applies only to the recorded scopes. See the [device matrix](device-matrix.md) for missing coverage.
