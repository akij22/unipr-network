import type { Device, NetworkConfig, Port } from "../domain/types";
export function port(id: string, suffix: string, ip: string | null, prefix = 24): Port {
  return { id, mac: `02:00:00:00:00:${suffix}`, address: ip ? { ip, prefix } : null };
}

export function host(n: number, ip: string, gateway: string | null, prefix = 24): Device {
  return {
    id: `host-${n}`,
    kind: "host",
    ports: [port("eth0", `0${n}`, ip, prefix)],
    addressing: { mode: "manual", gateway },
  };
}

export function router(n: number, ports: Port[]): Extract<Device, { kind: "router" }> {
  return {
    id: `router-${n}`,
    kind: "router",
    ports,
    routes: [],
    nat: null,
    dhcpScopes: [],
  };
}

export function link(
  id: string,
  from: string,
  fromPort: string,
  to: string,
  toPort = "eth0",
): NetworkConfig["links"][number] {
  return {
    id,
    ends: [
      { deviceId: from, portId: fromPort },
      { deviceId: to, portId: toPort },
    ],
  };
}

export const source = host(1, "192.168.1.10", "192.168.1.1");
export const destination = host(2, "192.168.2.10", "192.168.2.1");
export const gateway = port("eth0", "11", "192.168.1.1");
export const firstLink = link("link-1", "host-1", "eth0", "router-1");
export const singleRouterLayout = {
  "host-1": { name: "Host 1", x: -4, z: 2 },
  "router-1": { name: "Router 1", x: 0, z: -2 },
  "host-2": { name: "Host 2", x: 4, z: 2 },
};

export const transit = link("link-2", "router-1", "eth1", "router-2");
export const westRouter = {
  ...router(1, [gateway, port("eth1", "12", "10.0.0.0", 31)]),
  routes: [
    {
      id: "to-east",
      destination: { ip: "192.168.2.0", prefix: 24 },
      nextHop: "10.0.0.1",
      outPortId: "eth1",
    },
  ],
};
export const eastTransit = port("eth0", "21", "10.0.0.1", 31);
export const eastRouter = {
  ...router(2, [eastTransit, port("eth1", "22", "192.168.2.1")]),
  routes: [
    {
      id: "to-west",
      destination: { ip: "192.168.1.0", prefix: 24 },
      nextHop: "10.0.0.0",
      outPortId: "eth0",
    },
  ],
};
