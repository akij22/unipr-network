import { labs } from "../content/labs";

const key = "unipr.solved-challenges.v1";
const challengeIds = new Set(
  labs.filter((lab) => lab.kind === "challenge").map((lab) => lab.id),
);
export type ProgressStorage = Pick<Storage, "getItem" | "setItem">;

function read(storage: ProgressStorage): string[] {
  const ids: unknown = JSON.parse(storage.getItem(key) ?? "[]");
  if (!Array.isArray(ids) || !ids.every((id) => challengeIds.has(id)))
    throw new Error("Invalid Challenge progress");
  return [...new Set<string>(ids)];
}

export function openProgress(
  getStorage: () => ProgressStorage = () => window.localStorage,
) {
  let storage: ProgressStorage | undefined;
  let solvedChallengeIds: readonly string[] = [];
  try {
    storage = getStorage();
    solvedChallengeIds = read(storage);
  } catch {
    storage = undefined;
  }
  const snapshot = () => ({ solvedChallengeIds, progressMemoryOnly: !storage });
  return {
    snapshot,
    solve(id: string) {
      if (solvedChallengeIds.includes(id)) return snapshot();
      solvedChallengeIds = [...solvedChallengeIds, id];
      if (storage) {
        try {
          // Another tab may have updated the record since startup.
          const saved = read(storage);
          solvedChallengeIds = [...new Set([...saved, ...solvedChallengeIds])];
          if (solvedChallengeIds.length !== saved.length)
            storage.setItem(key, JSON.stringify(solvedChallengeIds));
        } catch {
          storage = undefined;
        }
      }
      return snapshot();
    },
  };
}
