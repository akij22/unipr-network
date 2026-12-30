# Web lab acceptance checks

Use these scenarios to choose regression checks. Record actual runs with the date, revision, browser or device, inputs, outcome and any gaps. The scenarios themselves describe expected behavior.

| Exercise | What to verify | Related tests |
| --- | --- | --- |
| Explore Switched LAN | Open **File → Labs** by keyboard or touch. Cancel a dirty switch, then save and continue. Follow the brief, inspect a packet and a device, then recall the brief. Move a host and compare **Reset network** with **Reset lab**. Save a copy and verify that it reopens without the brief. | [Labs](../../tests/e2e/labs.spec.ts), [controller](../../src/app/controller.test.ts) |
| Troubleshoot a challenge | Check each starting fault, reveal hints and confirm the explanation. Try a shortcut that bypasses the intended path, then repair the network and check again. Verify the Ethernet loop prevents simulation while cables remain editable. Compare the live cursor before and after the check. | [Challenges](../../tests/e2e/challenge.spec.ts), [progress](../../tests/e2e/progress.spec.ts) |
| Build and edit | Place two hosts, connect them, move one and try an invalid address. Check that the cable follows and the last valid address survives. | [Connections](../../tests/e2e/connections.spec.ts), [editor](../../tests/e2e/editor.spec.ts) |
| Trace a ping | Use two hosts on the same subnet with empty caches. Follow ARP and ICMP, then seek backward and forward. Compare packets, tables, captions and explanations at the same event. Try starting from the past. | [Ping](../../tests/e2e/ping.spec.ts), [history](../../src/runtime/history.test.ts) |
| Distinguish failures | Try a valid but unanswered destination and a malformed address. Only the former should produce simulated traffic. Check that resource failures offer recovery without inventing a network result. | [Engine](../../src/simulation/engine.test.ts), [recovery](../../tests/e2e/recovery.spec.ts) |
| Preserve state | After learning entries, cancel a second operation. Compare the restored state with the first result. Move a node, then change a cable and check the different effects on history. Exercise Reset separately. | [Session](../../src/runtime/session.test.ts), [history and storage](../../tests/e2e/history-storage.spec.ts) |
| Inspect services | Start DHCP explicitly and inspect the assigned address across steps. For ICMP PAT, compare identifiers before and after translation and on the reply. | [DHCP](../../tests/e2e/dhcp.spec.ts), [NAT](../../tests/e2e/nat.spec.ts) |
| Reopen a save | Save after a simulation, reopen and check layout and clean state. Check malformed documents and failed writes separately. | [Saves](../../tests/e2e/saves.spec.ts), [documents](../../src/storage/documents.test.ts) |

For a cross-tab regression, keep a trace active in one tab while opening the same origin in another. Return to the first tab and seek beyond the in-memory cache. Check for missing history. Repeat playback after backgrounding the tab and compare event order and final state rather than elapsed wall time.

## Packet flow on the canvas

1. Run a routed ping through a switch with empty caches. During playback, follow the ARP exchange and ICMP echo request and reply. Check the highlighted cable and both endpoints against the current event. The packet should move once toward the receiving port even when the cable was drawn in the opposite direction.
2. Pause on a transfer, then use Previous, Next and the timeline. Check that the marker stays still and the label identifies the protocol and direction. Repeat with reduced motion enabled. The observed packet and device tables should agree at the same step.
3. Stop on a switch forwarding decision or a route lookup. Check that the processing device stands out without showing a packet in transit. Resume and verify that the next transfer follows the chosen link.
4. Pan, zoom and move a device. Check that the marker follows the cable and leaves the connection handles usable. Reset the network and verify that simulation highlights clear while cables and layout remain.
5. Connect two hosts on the same subnet with empty caches. Step from the local ARP request to its transmission and then to the receiving host. Check that the badges, cable and packet fade smoothly between steps without moving the devices. Reverse the sequence, advance rapidly and reset during a transition. No previous highlight should remain after the transition settles. With reduced motion enabled, each step should appear immediately.

Historical evidence for [cable editing and keyboard deletion](drag-connections.md) and [theme checks](india-theme.md) applies only to the recorded scopes. See the [device matrix](device-matrix.md) for missing coverage.

## Lab Library journey, 2026-12-30

On macOS 27.2.1, the [library](../../tests/e2e/labs.spec.ts), [challenge](../../tests/e2e/challenge.spec.ts) and [progress](../../tests/e2e/progress.spec.ts) specs passed all 51 cases at `eb1cb85`. Playwright 1.64.1 ran Chromium 156, WebKit 27.2 and Chromium with Pixel 7 touch emulation sequentially by invocation. The runner used an isolated Vite port (5298) for this checkout.

The preset checks used keyboard, pointer and emulated touch at 1440×900, 390×844 and 844×390. At 390×844 the original sheet intercepted taps on Switch 1. The shorter scrollable brief now leaves the switch reachable. Escape returned focus to each library opener, and closing the brief returned focus to its top-bar control.

The follow-up to `eb1cb85` reran the strengthened Missing Default Gateway journey on all three projects. All three passed. The inspector showed the same port addresses, peer ports and host gateways after cancelling and confirming the explanation. Editing Host 1’s gateway, checking the solution, resetting the lab and reloading retained the completion in the library.

Both UI guardrail tests and all 178 Vitest tests passed. Typecheck and production build passed. Vite warned about a chunk over 500 kB and Playwright reported that FORCE_COLOR overrides NO_COLOR. No cases were skipped in the selected projects. Firefox was outside this run. Physical iPhone and Android touch and software keyboards remain unverified.

### Full Lab Library regression run, 2026-12-30

Playwright ran all 336 functional cases across Firefox, WebKit, Chromium and Pixel 7 emulation. 333 passed and none failed. The three desktop projects skipped the phone-only touch menu case, which passed in mobile Chromium. The run used four workers, an isolated Vite server on port 5299 and a temporary macOS preferences home via `CFFIXED_USER_HOME` to avoid Firefox's profile startup failure.

Coverage included switching between the compact terminal and brief, checking a repair with storage blocked in both page and worker, moving a device during playback and reopening a saved canvas view. All 182 Vitest tests, typecheck and production build passed. Vite warned about the 669 kB main chunk and Playwright reported that FORCE_COLOR overrides NO_COLOR. Physical iPhone and Android input and the separate performance suite were outside this run.
