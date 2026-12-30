import { openDatabase } from "./database";
import { cleanupAbandonedJournals, createJournal, type Journal } from "./journal";

export async function openWorkerJournal(): Promise<Journal> {
  try {
    const db = await openDatabase();
    try {
      await cleanupAbandonedJournals(db);
      return createJournal(db);
    } catch (error) {
      db.close();
      throw error;
    }
  } catch {
    return createTemporaryJournal();
  }
}

// One live operation per worker. Bound serialized snapshots and deltas together
// and fail through the normal history error path instead of evicting steps.
export function createTemporaryJournal(limit = 8 * 1024 * 1024): Journal {
  let active: string | null = null;
  let used = 0;
  const checkpoints = new Map<number, string>();
  const events: string[] = [];
  function reserve(length: number) {
    if (used + length > limit) throw new Error("HISTORY_CAPACITY");
    used += length;
  }
  function requireActive(id: string) {
    if (id !== active) throw new Error("HISTORY_NOT_ACTIVE");
  }
  return {
    async initialize(id, state) {
      if (active !== null) throw new Error("HISTORY_ALREADY_ACTIVE");
      const initial = JSON.stringify(state);
      reserve(initial.length);
      checkpoints.set(0, initial);
      active = id;
    },
    async append(id, event, state) {
      requireActive(id);
      const delta = JSON.stringify(event);
      const snapshot = state && JSON.stringify(state);
      reserve(delta.length + (snapshot?.length ?? 0));
      events.push(delta);
      if (snapshot) checkpoints.set(event.index, snapshot);
    },
    async read(id, from, to) {
      requireActive(id);
      let index = 0;
      for (const step of checkpoints.keys()) {
        if (step > from) break;
        index = step;
      }
      return {
        checkpoint: { index, state: JSON.parse(checkpoints.get(index)!) },
        events: events.slice(index, to).map((value) => JSON.parse(value)),
      };
    },
    async clear(id) {
      if (id !== active) return;
      active = null;
      used = 0;
      checkpoints.clear();
      events.length = 0;
    },
  };
}
