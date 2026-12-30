import type { Verification } from "../content/labs";
import type { Issue, NetworkConfig, Result } from "../domain/types";
import type { NetworkState, Operation, SimEvent } from "../simulation/types";
export type Projection = {
  revision: number;
  operationId: string | null;
  cursor: number;
  frontier: number;
  total: number | null;
  status: "idle" | "active" | "completed" | "failed" | "resource-error";
  event: SimEvent | null;
  state: NetworkState;
};
export type SessionCommand =
  | { type: "load"; network: NetworkConfig }
  | { type: "start"; operation: Operation }
  | { type: "next" }
  | { type: "seek"; index: number }
  | { type: "cancel" }
  | { type: "reset" };
export type VerificationCommand = {
  type: "verify";
  labId: string;
  network: NetworkConfig;
  verification: Verification;
};
export type CheckResult =
  | { kind: "solved"; message: string }
  | {
      kind: "structural" | "protocol" | "resource";
      message: string;
      problem?: Issue;
    };
export type WorkerRequest<Command = SessionCommand | VerificationCommand> = {
  requestId: number;
  revision: number;
  operationId: string | null;
  command: Command;
};
export type WorkerResponse = {
  requestId: number;
  revision: number;
  operationId: string | null;
  labId: string | null;
  result: Result<Projection | CheckResult>;
};
export interface SimulationClient {
  request(request: WorkerRequest): Promise<Result<Projection | CheckResult>>;
  dispose(): void;
}
