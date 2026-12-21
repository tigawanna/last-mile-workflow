"use client";

import { useSyncExternalStore } from "react";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { messageMixKeys, type MessageMixKey } from "@/modules/dev/message-mix";

export type SimulationState = {
  running: boolean;
  total: number;
  sent: number;
  counts: Record<string, number>;
  error: string | null;
  /** What gets mixed in besides clean payments. Shared by the panel and the palette. */
  include: readonly MessageMixKey[];
};

const idle: SimulationState = {
  running: false,
  total: 0,
  sent: 0,
  counts: {},
  error: null,
  include: messageMixKeys,
};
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
export function setMessageMix(include: readonly MessageMixKey[]) {
  set({ include });
}

export async function startSimulation(count: number, durationMs: number) {
  const { include } = state;
  if (state.running) return;
  stopRequested = false;
  set({ running: true, total: count, sent: 0, counts: {}, error: null });
  const gap = count > 1 ? durationMs / count : 0;

  for (let index = 0; index < count && !stopRequested; index += 1) {
    const started = Date.now();
    try {
      const outcome = await unwrap(
        api().dev.post({
          action: "simulate",
          include: [...include],
        }),
      );
      if (!("outcomes" in outcome)) throw new Error("Simulation failed.");
      const counts = { ...state.counts };
      for (const key of outcome.outcomes) counts[key] = (counts[key] ?? 0) + 1;
      set({ sent: state.sent + 1, counts });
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
