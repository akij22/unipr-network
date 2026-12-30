import { expect, it, vi } from "vitest";
import { labs } from "../content/labs";
import { ok } from "../domain/types";
import { createSimulationClient } from "./client";
import type {
  VerificationCommand,
  WorkerRequest,
  WorkerResponse,
} from "./messages";

it.each(["requestId", "revision", "operationId", "labId"] as const)(
  "does not accept a verification response with a mismatched %s",
  async (field) => {
    const lab = labs.find((entry) => entry.id === "missing-default-gateway");
    if (lab?.kind !== "challenge") throw new Error("Expected a challenge");
    const worker = {
      onmessage: null as ((event: MessageEvent<WorkerResponse>) => void) | null,
      postMessage: vi.fn(),
    };
    const client = createSimulationClient(worker as unknown as Worker);
    const request: WorkerRequest<VerificationCommand> = {
      requestId: 1,
      revision: 1,
      operationId: "manual",
      command: {
        type: "verify",
        labId: lab.id,
        network: lab.network,
        verification: lab.verification,
      },
    };
    const pending = client.request(request);
    const response: WorkerResponse = {
      requestId: request.requestId,
      revision: request.revision,
      operationId: request.operationId,
      labId: lab.id,
      result: ok({ kind: "solved", message: "Passed" }),
    };
    worker.onmessage?.(
      new MessageEvent("message", {
        data: {
          ...response,
          [field]: field === "requestId" || field === "revision" ? 2 : "other",
        },
      }),
    );
    if (field === "requestId") {
      // Unknown request IDs are ignored. The matching response can still arrive.
      worker.onmessage?.(
        new MessageEvent("message", {
          data: {
            ...response,
            result: ok({ kind: "protocol", message: "Ping failed" }),
          },
        }),
      );
      expect(await pending).toMatchObject({
        ok: true,
        value: { kind: "protocol" },
      });
    } else {
      expect(await pending).toMatchObject({
        ok: false,
        issue: { code: "STALE_RESPONSE" },
      });
    }
  },
);
