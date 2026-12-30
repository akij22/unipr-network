import type { Lab } from "../content/labs";
import type { NetworkConfig, PortRef, Issue } from "../domain/types";
import type { SavedNetworkSummary } from "../storage/documents";
import type { CheckResult, Projection } from "../runtime/messages";
import type { AppAction } from "./actions";
export type NetworkDocument = {
  schema: 1;
  id: string;
  name: string;
  network: NetworkConfig;
  layout: Record<string, { name: string; x: number; z: number }>;
  view: {
    cameraPosition: [number, number, number];
    target: [number, number, number];
    depth: "ethernet" | "ip" | "full";
    /** Optional for compatibility with configurations saved by the 3D lab. */
    viewport?: { x: number; y: number; zoom: number };
  };
};
export type AppState = {
  lab: Lab | null;
  revealedHints: number;
  explanationRevealed: boolean;
  solvedChallengeIds: readonly string[];
  progressMemoryOnly: boolean;
  checking: boolean;
  checkResult: Pick<CheckResult, "kind" | "message"> | null;
  document: NetworkDocument;
  projection: Projection;
  selection: { kind: "device" | "link"; id: string } | null;
  tutorial: boolean;
  playing: boolean;
  busy: boolean;
  dirty: boolean;
  runtimeReady: boolean;
  viewEpoch: number;
  issue: Issue | null;
  connection: { from: PortRef | null } | null;
  notice: string | null;
  savedNetworks: SavedNetworkSummary[];
  savesLoading: boolean;
};
export interface AppController {
  getSnapshot(): AppState;
  subscribe(listener: () => void): () => void;
  dispatch(action: AppAction): Promise<void>;
  dispose(): void;
}
