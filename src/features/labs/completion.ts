import type { AppState } from "../../app/types";
import type { Lab } from "../../content/labs";

export function completion(state: AppState, lab: Lab) {
  const active = state.lab?.id === lab.id;
  const completed = lab.kind === "challenge" && state.solvedChallengeIds.includes(lab.id);
  const solvedPreviously = completed && active && state.checkResult?.kind !== "solved";
  return { solved: completed && !solvedPreviously, solvedPreviously };
}
