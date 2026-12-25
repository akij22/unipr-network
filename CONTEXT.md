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
