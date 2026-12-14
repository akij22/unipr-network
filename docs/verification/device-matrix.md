# Browser and device coverage

The [Playwright projects](../../playwright.config.ts) define automated targets. The [2026-11-26 verification note](drag-connections.md) records 75 focused cases across three projects for device settings, services, connections, deletion and canvas motion. This evidence predates subsequent edits.

| Target | Evidence or gap |
| --- | --- |
| Desktop Chromium | Included in the focused run. |
| Desktop WebKit | Included in the focused run. Safari on iPhone still requires hardware verification. |
| Mobile Chromium | Pixel 7 emulation included in the focused run. |
| Desktop Firefox | Outside that run. The [README](../../README.md) records a local launch failure. Recheck before reporting current status. |
| Physical iPhone and Android phone | Pending in the cited evidence. Record each device independently. |

## Manual sweep

Use trusted HTTPS for a phone connecting over the LAN. Confirm the origin and secure context before diagnosing unavailable browser APIs. Keep saved data on the same origin throughout a persistence test.

1. On desktop, navigate with the keyboard, connect ports, edit fields and use deletion shortcuts. Check focus after closing dialogs and confirm that editing text never deletes a device.
2. On a phone, use portrait and landscape, open the software keyboard, edit an address and reach playback controls while keeping the topology useful. Try tap-to-connect, pan and zoom without relying on hover.
3. Run a ping, background and resume the tab, seek, save and reopen. Check for actionable feedback when storage is unavailable.

Record date, revision, OS, browser version, viewport, input method, actual hardware or emulation, actions, results and unresolved issues. Keep prototype observations separate from application runs.
