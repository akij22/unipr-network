import { createContext, useContext, useEffect, useState } from "react";

/** Allow the 180ms CSS fade to finish painting before removing the outgoing visual. */
export const FLOW_EXIT_DURATION_MS = 210;

export type FlowTransitionContextValue = {
  hasEvent: boolean;
  reducedMotion: boolean;
};

export const FlowTransitionContext = createContext<FlowTransitionContextValue>({
  hasEvent: false,
  reducedMotion: false,
});

export function useFlowTransitionContext(): FlowTransitionContextValue {
  return useContext(FlowTransitionContext);
}

export type ExitTransitionState<T> = {
  key: string | null;
  value: T | null;
  exiting: { id: number; value: T } | null;
  nextExitId: number;
};

export function createExitTransitionState<T>(
  key: string | null,
  value: T | null,
): ExitTransitionState<T> {
  return {
    key,
    value,
    exiting: null,
    nextExitId: 1,
  };
}

/** Pure transition reducer for purely presentational exit ghosts.
 * - Reduced motion or reset/cancel (immediateClear) clears any ghost immediately.
 * - Changing from an active value to null or a different key spawns at most one
 *   exiting snapshot, replacing any prior ghost without stacking.
 * - Re-entering from null cancels any lingering ghost immediately.
 * - Keeping the same key (e.g. during device drag or pause/play toggle) preserves
 *   the current state without spawning a ghost or replaying enter motion. */
export function advanceExitTransition<T>(
  prev: ExitTransitionState<T>,
  nextKey: string | null,
  nextValue: T | null,
  immediateClear: boolean,
): ExitTransitionState<T> {
  if (immediateClear) {
    if (
      prev.key === nextKey &&
      prev.value === nextValue &&
      prev.exiting === null
    ) {
      return prev;
    }
    return {
      key: nextKey,
      value: nextValue,
      exiting: null,
      nextExitId: prev.nextExitId,
    };
  }

  if (prev.key === nextKey) {
    if (prev.value === nextValue) return prev;
    return { ...prev, value: nextValue };
  }

  if (prev.key !== null && prev.value !== null) {
    return {
      key: nextKey,
      value: nextValue,
      exiting: { id: prev.nextExitId, value: prev.value },
      nextExitId: prev.nextExitId + 1,
    };
  }

  return {
    key: nextKey,
    value: nextValue,
    exiting: null,
    nextExitId: prev.nextExitId,
  };
}

export function clearExitedTransition<T>(
  prev: ExitTransitionState<T>,
  exitId: number,
): ExitTransitionState<T> {
  if (!prev.exiting || prev.exiting.id !== exitId) return prev;
  return { ...prev, exiting: null };
}

export function useExitTransition<T>(
  value: T | null,
  key: string | null,
  immediateClear: boolean,
  durationMs: number = FLOW_EXIT_DURATION_MS,
): { id: number; value: T } | null {
  const [state, setState] = useState<ExitTransitionState<T>>(() =>
    createExitTransitionState(key, value),
  );

  const next = advanceExitTransition(state, key, value, immediateClear);
  if (next !== state) {
    setState(next);
  }

  const exitingId = next.exiting?.id ?? null;

  useEffect(() => {
    if (exitingId === null) return;
    const timer = window.setTimeout(() => {
      setState((current) => clearExitedTransition(current, exitingId));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [exitingId, durationMs]);

  return next.exiting;
}
