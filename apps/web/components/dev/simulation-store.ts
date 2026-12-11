"use client";

import { useSyncExternalStore } from "react";

import { postJson } from "@/src/data-access-layer/api";

type SimulatedResult = {
  scenario: string;
  from: string;
  result: { status: string; error?: string | null } | null;
};

export type SimulationState = {
  running: boolean;
  total: number;
  sent: number;
  counts: Record<string, number>;
  error: string | null;
};

const idle: SimulationState = { running: false, total: 0, sent: 0, counts: {}, error: null };
let state: SimulationState = idle;
let stopRequested = false;
const listeners = new Set<() => void>();

function set(next: Partial<SimulationState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function useSimulation(): SimulationState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => idle,
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends `count` simulated WhatsApp messages, spread over `durationMs`, one request at
 * a time. Lives outside React so it keeps running when the dev tools sheet closes.
 */
export async function startSimulation(count: number, durationMs: number, withProblems: boolean) {
  if (state.running) return;
  stopRequested = false;
  set({ running: true, total: count, sent: 0, counts: {}, error: null });
  const gap = count > 1 ? durationMs / count : 0;

  for (let index = 0; index < count && !stopRequested; index += 1) {
    const started = Date.now();
    try {
      const outcome = await postJson<SimulatedResult>("/api/dev", {
        action: "simulate",
        withProblems,
      });
      const key = outcome.result?.status ?? "stored";
      set({
        sent: state.sent + 1,
        counts: { ...state.counts, [key]: (state.counts[key] ?? 0) + 1 },
      });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : "Simulation failed." });
      break;
    }
    // Jitter keeps a "50 overnight" run from looking like a metronome.
    const jittered = gap * (0.5 + Math.random());
    await wait(Math.max(0, jittered - (Date.now() - started)));
  }
  set({ running: false });
}

export function stopSimulation() {
  stopRequested = true;
}
