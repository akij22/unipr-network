# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
University networking students (such as UniPR students) preparing labs and exams, alongside independent self-learners studying Ethernet and IPv4 fundamentals.

## Product Purpose
UniPRNetwork is a browser-based interactive learning lab for Ethernet and IPv4. Learners build a topology, configure devices, run a simulated ping or explicit DHCP request, and inspect packets, device state, and explanations at each step. Success means observable cause and effect that explains why traffic succeeds, rewrites, or fails—without installation, accounts, or a simulation backend.

## Positioning
Unlike commercial-device emulators or vendor CLI simulators, UniPRNetwork prioritizes observable protocol decisions, deterministic virtual-time step history (previous, next, and seek without rerunning protocols), and synchronized inspection across the topology canvas, tables, packet fields, host terminals, and theory explanations entirely in the browser.

## Operating Context
- Runs client-side in desktop and smartphone browsers (HTTPS recommended for full browser API support in production and on physical phones).
- Core workflows: placing and connecting devices on a topology canvas; configuring interfaces, static routes, DHCP, and ICMP PAT; launching pings from the simulation dialog or a host terminal (`help`, `ipconfig`, `ping <IPv4>`); explicitly requesting DHCP leases; stepping through virtual-time traces; reading contextual protocol theory; and saving/reopening named networks locally.
- Uses synthetic networks for tests and shared evidence; saved configurations and temporary journals live locally in the browser origin and profile.

## Capabilities and Constraints
- **Modeled protocol scope:** Wired Ethernet (no collisions, VLANs, STP, or Wi-Fi), ARP (finite retries, no automatic cache expiration), IPv4 (no fragmentation; `/31` router-to-router links supported, not as DHCP LANs), ICMP (Echo identifiers and corresponding replies/errors), DHCP (broadcast DORA, router-integrated server, infinite leases, no renewal/relay/DNS options), and ICMP PAT (no TCP/UDP PAT, nested NAT, or port forwarding).
- **Execution boundaries:** Simulations run inside the browser in a Web Worker using deterministic virtual time; rendering speed and background tab throttling never decide protocol outcomes. No real network traffic, system commands, simulation server, or user accounts.
- **State and storage boundaries:** Named documents (configuration, identity, layout, viewport—without learned state) are kept separate from temporary IndexedDB journals protected by Web Locks. No synchronization or recovery promises after site data is cleared.
- **Terminology:** Preserve the domain vocabulary defined in `CONTEXT.md` (Broadcast Domain, IPv4 Subnet, Network, Transit Network, Boundary Device, Inter-Network Path, Observed State).
- **Scale:** No fixed device-count limits; browser resource usage depends on topology size and history length and is evaluated by measurements.
- **Verification gaps (undecided/pending):** Physical iOS and Android checks are pending device availability; local Firefox Playwright execution currently fails before loading the app.
- **Legacy source:** Legacy Three.js components remain in the repository but are outside the active React Flow workspace.

## Brand Commitments
- Product name: `UniPRNetwork`.
- Independent educational project with no official University of Parma (UniPR) affiliation, endorsement, or institutional branding assets.
- Interface text, errors, tutorials, and educational explanations are English only.
- No promises of backend services, accounts, cloud sync, or recovery after clearing browser data.

## Evidence on Hand
- Working web application, documentation, and verification notes: `README.md`, `CONTEXT.md`, `testing.md`, `docs/ui-standards.md`, and `docs/verification/` (`device-matrix.md`, `performance.md`, `acceptance.md`, `drag-connections.md`, `india-theme.md`).
- Existing icon assets: `public/device-icons/` and `public/favicon.svg`.
- **Absences not to fabricate:** No official UniPR endorsement, testimonials, user metrics, pricing, press coverage, or external benchmark claims beyond local verification documents.

## Product Principles
- Favor observable cause and effect over visual spectacle or commercial-device emulation.
- Keep protocol decisions, modeling simplifications, and failures transparent and tied to the observed step.
- Keep simulation, storage, and learning self-contained and deterministic inside the browser.
- Preserve synchronized reversible inspection across the canvas, tables, packet details, terminal transcripts, and explanations.
- Keep controls reachable on desktop and smartphone browsers with keyboard, touch, and single-pointer alternatives.

## Accessibility & Inclusion
- Support desktop and smartphone browsers with responsive layouts and safe-area handling.
- Target WCAG AA accessibility: pair status colors with text or another accessible cue, provide keyboard, touch, and single-pointer alternatives to hover, precision dragging, and multi-touch, and protect form editing and dialogs from canvas shortcuts.
- English-only interface and educational content.
