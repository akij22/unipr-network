import { createSession } from "./session";
import { openDatabase } from "../storage/database";
import { createJournal, cleanupAbandonedJournals } from "../storage/journal";
import { fail, issue } from "../domain/types";
import type { WorkerRequest, WorkerResponse } from "./messages";
const scope = self as unknown as DedicatedWorkerGlobalScope;
const ready = openDatabase().then(async (db) => {
  await cleanupAbandonedJournals(db);
  return createSession({ devices: [], links: [] }, 0, createJournal(db));
});
scope.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const request = e.data;
  const labId =
    request.command.type === "verify" ? request.command.labId : null;
  try {
    const session = await ready;
    const result = await session.handle(request);
    scope.postMessage({
      labId,
      requestId: request.requestId,
      revision: request.revision,
      operationId: request.operationId,
      result,
    } satisfies WorkerResponse);
  } catch (cause) {
    console.error("Simulation worker request failed", cause);
    scope.postMessage({
      labId,
      requestId: request.requestId,
      revision: request.revision,
      operationId: request.operationId,
      result: fail(
        issue(
          request.command.type === "verify"
            ? "WORKER_FAILURE"
            : "WORKER_STORAGE_FAILED",
          [],
          {},
          "resource",
        ),
      ),
    } satisfies WorkerResponse);
  }
};
