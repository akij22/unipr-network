# UniPRNetwork

Browser-based Ethernet and IPv4 learning lab where learners build topologies, run simulated ping or DHCP operations, and inspect packets, device state, and network structure at each virtual-time step.

## Language

### Network Structure

**Broadcast Domain**:
A maximal connected group of ports linked through cables, switches, bridges, and hubs, terminating at host and router ports.
_Avoid_: Collision domain, VLAN

**IPv4 Subnet**:
An IPv4 address block identified by its network address and prefix length (for example, `192.168.1.0/24`), derived from addresses configured or learned via DHCP at the observed step.
_Avoid_: Segment, LAN (when referring strictly to Layer 3 addressing)

**Network**:
A cabled broadcast domain paired with its observed IPv4 subnet analysis, representing a distinct Ethernet segment and its Layer 3 addressing. Excludes completely unconnected devices.
_Avoid_: Group, cluster, zone (except when referring strictly to the canvas visual overlay)

**Transit Network**:
A point-to-point network directly connecting two router ports (including `/30` and `/31` links), treated as a network with a transit role between LANs.
_Avoid_: Backbone, tunnel

**Boundary Device**:
A router whose ports participate in one or more networks, bridging them at Layer 3 rather than belonging inside a single broadcast domain.
_Avoid_: Member device (for routers), bridge

**Inter-Network Path**:
A Layer 3 forwarding sequence from a source network to a destination network across boundary routers, static or default routes, and any NAT boundary, evaluated in both forward and return directions.
_Avoid_: Cable path, link chain

**Observed State**:
The complete device and addressing state at the currently viewed simulation step, combining static configuration with learned entries such as DHCP leases, ARP tables, MAC tables, and NAT bindings.
_Avoid_: Live state, static config

### Workspace Surfaces

**Top Chrome**:
The single top bar holding workspace menus and, when an operation is active, the simulation playback controls.
_Avoid_: Navbar, toolbar, header bar

**Contextual Rail**:
The single right-hand inspection panel (rendered as a bottom sheet on compact viewports) for focused inspection or configuration of one target at a time—device, packet, device catalog, or active Lab.
_Avoid_: Sidebar, side panel, floating inspector

**Bottom Dock**:
The collapsible bottom workspace region hosting simulated host terminals and its status strip, which resizes the canvas rather than covering it.
_Avoid_: Footer, bottom drawer, console popup

**Canvas Overlay**:
A non-blocking visual layer tied directly to the topology canvas (such as network highlights, viewport controls, or compact event captions) that never obscures interactive canvas nodes on mobile.
_Avoid_: Floating card, HUD, popup

**Modal Dialog**:
A blocking centered dialog for discrete workflows such as composing a ping, saving or opening a network, or reading protocol reference details.
_Avoid_: Popup, overlay, lightbox

### Workspace Modes

**Edit Mode**:
The default topology-authoring state when no simulation operation is active, using neutral dark chrome without the playback row.
_Avoid_: Design mode, static mode, idle mode

**Simulation Mode**:
The active inspection state when a ping or DHCP operation has started or retains history, marked by warm amber canvas illumination and the playback row in the Top Chrome.
_Avoid_: Playback mode, live mode, run mode

### Lab Library

**Lab Library**:
The built-in catalog of immutable preconfigured learning activities bundled with the app, distinct from user-saved networks in `My networks`.
_Avoid_: Template gallery, scenario list, saved networks

**Lab**:
An immutable built-in learning activity in the Lab Library that opens as an in-memory working copy on the canvas, classified as either a Preset or a Challenge.
_Avoid_: Scenario, lesson, blueprint

**Preset**:
A working, preconfigured Lab topology meant for immediate exploration and simulation without a fault to repair.
_Avoid_: Example, template, demo

**Challenge**:
A Lab topology containing one or more intentional configuration or cabling faults paired with a verifiable objective for the learner to repair.
_Avoid_: Quiz, exercise, puzzle, troubleshoot mode

**Lab brief**:
The panel that describes the active Lab. A Preset suggests experiments. A Challenge presents the objective, hints, explanation and **Check solution** action.

**Challenge attempt**:
The learner’s work from opening or resetting a Challenge until they reset the Lab or leave it. Editing the network and using **Reset network** keep the same attempt.

**Solved**:
The current Challenge configuration passed **Check solution**. Running a ping or revealing the explanation alone cannot earn this status.

**Solved previously**:
The browser remembers a successful check for this Challenge, but the current configuration has no confirmed pass. See [ADR 0003](docs/adr/0003-lab-library-and-challenge-verification.md).
