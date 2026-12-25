# Model visual networks as L2 broadcast domains enriched with L3 IPv4 subnets

We define each **Network** in the topology view as a cabled **Broadcast Domain** (Ethernet ports linked through cables, switches, bridges, and hubs) annotated with its observed **IPv4 Subnet** analysis at the current simulation step, rather than grouping devices solely by IPv4 CIDR or solely by Layer 2 connectivity. Routers act as **Boundary Devices** outside individual segment zones and connect networks across ports, while direct router-to-router links (including `/30` and `/31` links) appear as **Transit Networks**. This model keeps Layer 2 devices and unassigned DHCP hosts visible, preserves the educational distinction between switching and routing, and turns addressing mistakes (mixed subnets on one segment, duplicate subnets across disconnected segments) into explicit diagnostics.

## Considered Options

- **Pure L3 IPv4 subnet grouping**: rejected because switches, bridges, hubs, and pending-DHCP hosts have no IPv4 address, and duplicate subnets on disconnected segments would falsely merge.
- **Pure L2 broadcast domains**: rejected because learners also need to see IPv4 prefix boundaries, subnet mismatches, routing paths, and NAT boundaries.
