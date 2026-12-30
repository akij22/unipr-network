import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { labs } from "../content/labs";
import { createTemporaryJournal } from "../storage/worker-journal";
import type { WorkerRequest, WorkerResponse } from "./messages";
import { createSession } from "./session";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

it.each(["denied", "blocked"])("loads and verifies a challenge with IndexedDB %s", async (mode) => {
  vi.stubGlobal("indexedDB", {
    open() {
      if (mode === "denied") throw new DOMException("Denied", "SecurityError");
      const request = new IDBOpenDBRequest();
      queueMicrotask(() => request.dispatchEvent(new IDBVersionChangeEvent("blocked")));
      return request;
    },
  });
  const postMessage = vi.fn<(response: WorkerResponse) => void>();
  const worker = { postMessage } as unknown as DedicatedWorkerGlobalScope;
  vi.stubGlobal("self", worker);
  await import("./simulation.worker");
  const lab = labs.find((entry) => entry.id === "missing-default-gateway");
  if (lab?.kind !== "challenge") throw new Error("Missing challenge");
  let requestId = 0;
  async function send(command: WorkerRequest["command"], operationId: string | null = null) {
    await worker.onmessage!(new MessageEvent("message", {
      data: { requestId: ++requestId, revision: 1, operationId, command },
    }));
    return postMessage.mock.calls.at(-1)![0].result;
  }
  expect(await send({ type: "load", network: lab.network })).toMatchObject({ ok: true });
  expect(await send({
    type: "verify", labId: lab.id, network: lab.network, verification: lab.verification,
  })).toMatchObject({ ok: true, value: { kind: "protocol" } });
  await send({ type: "start", operation: {
    kind: "ping", sourceId: "host-1", destination: "192.168.2.10",
  } }, "ping");
  const first = await send({ type: "next" }, "ping");
  expect(first).toMatchObject({ ok: true, value: { cursor: 1 } });
  expect(await send({ type: "seek", index: 0 }, "ping")).toMatchObject({
    ok: true, value: { cursor: 0 },
  });
  expect(await send({ type: "next" }, "ping")).toEqual(first);
});

it("reports memory exhaustion through the existing history failure path", async () => {
  const network = labs[0].network;
  const journal = createTemporaryJournal(1);
  const session = createSession(network, 1, journal);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await session.handle({
    requestId: 1, revision: 1, operationId: "ping",
    command: { type: "start", operation: {
      kind: "ping", sourceId: "host-1", destination: "192.168.2.10",
    } },
  });
  expect(result).toMatchObject({ ok: true, value: { status: "resource-error" } });
});
