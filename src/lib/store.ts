"use client";

import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";
import { createDemo } from "./demo";
import {
  createInnings,
  changeKeeper,
  playingXI,
  recordBall,
  statsFor,
  setOpeningBatters,
  switchStrike,
  teamById,
  undoBall,
} from "./scoring";
import type { BallInput, Match, OpeningBatters } from "./types";
import { matchSchema } from "./schemas";

type State = {
  matches: Match[];
  activeId: string;
  dark: boolean;
  sound: boolean;
  error: string | null;
  savedAt: string | null;
  score: (input: BallInput) => void;
  switchStrike: () => void;
  undo: () => void;
  setBowler: (id: string) => void;
  setKeeper: (id: string) => void;
  setOpeners: (openers: OpeningBatters) => void;
  addMatch: (match: Match) => void;
  selectMatch: (id: string) => void;
  endInnings: () => void;
  startChase: (openers?: OpeningBatters) => void;
  abandon: () => void;
  toggleDark: () => void;
  toggleSound: () => void;
  clearError: () => void;
  importMatch: (data: unknown) => void;
};

const storage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      const message =
        "Local storage is full or unavailable. Download a JSON backup now.";
      if (useMatchStore.getState().error !== message) {
        queueMicrotask(() => {
          if (useMatchStore.getState().error !== message)
            useMatchStore.setState({ error: message, savedAt: null });
        });
      }
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* Storage can be disabled by the browser. */
    }
  },
};

export const useMatchStore = create<State>()(
  persist(
    (set, get) => {
      const mutate = (operation: (match: Match) => Match) => {
        try {
          const state = get();
          set({
            matches: state.matches.map((match) =>
              match.id === state.activeId ? operation(match) : match,
            ),
            savedAt: new Date().toISOString(),
            error: null,
          });
        } catch (error) {
          set({
            error:
              error instanceof Error
                ? error.message
                : "Unable to save this delivery.",
          });
        }
      };
      return {
        matches: [],
        activeId: "",
        dark: false,
        sound: false,
        error: null,
        savedAt: null,
        score: (input) => mutate((match) => recordBall(match, input)),
        switchStrike: () => mutate(switchStrike),
        undo: () => mutate(undoBall),
        setKeeper: (id) => mutate((match) => changeKeeper(match, id)),
        setOpeners: (openers) =>
          mutate((match) => setOpeningBatters(match, openers)),
        setBowler: (id) =>
          mutate((match) => {
            const index = match.innings.length - 1;
            const innings = match.innings[index];
            const stats = statsFor(match);
            if (id === innings.currentKeeperId)
              throw new Error(
                "Choose a different keeper before this player bowls.",
              );
            if (
              !playingXI(teamById(match, innings.bowlingTeamId)).some(
                (player) => player.id === id,
              )
            )
              throw new Error("Choose a player in the bowling XI.");
            if (stats.balls % 6 !== 0 && innings.deliveries.length)
              throw new Error("The bowler can only change between overs.");
            return {
              ...match,
              innings: match.innings.map((item, position) =>
                position === index ? { ...item, currentBowlerId: id } : item,
              ),
              updatedAt: new Date().toISOString(),
            };
          }),
        addMatch: (match) =>
          set((state) => ({
            matches: [
              match,
              ...state.matches.filter((item) => item.id !== match.id),
            ],
            activeId: match.id,
            savedAt: new Date().toISOString(),
          })),
        selectMatch: (id) => set({ activeId: id, error: null }),
        endInnings: () =>
          mutate((match) => ({
            ...match,
            status: match.innings.length === 1 ? "break" : "complete",
            updatedAt: new Date().toISOString(),
            innings: match.innings.map((innings, index) =>
              index === match.innings.length - 1
                ? { ...innings, declared: true, closed: true }
                : innings,
            ),
          })),
        startChase: (openers) =>
          mutate((match) => {
            if (match.status !== "break" || match.innings.length !== 1)
              throw new Error("Second innings is not ready.");
            return {
              ...match,
              status: "live",
              updatedAt: new Date().toISOString(),
              innings: [
                ...match.innings,
                createInnings(
                  teamById(match, match.innings[0].bowlingTeamId),
                  teamById(match, match.innings[0].battingTeamId),
                  openers,
                ),
              ],
            };
          }),
        abandon: () =>
          mutate((match) => ({
            ...match,
            status: "complete",
            noResult: true,
            updatedAt: new Date().toISOString(),
          })),
        toggleDark: () => set((state) => ({ dark: !state.dark })),
        toggleSound: () => set((state) => ({ sound: !state.sound })),
        clearError: () => set({ error: null }),
        importMatch: (data) => {
          const match = matchSchema.parse(data) as Match;
          get().addMatch(match);
        },
      };
    },
    {
      name: "cricketscore-pro-v1",
      version: 1,
      storage: createJSONStorage(() => storage),
      skipHydration: true,
      partialize: (state) => ({
        matches: state.matches,
        activeId: state.activeId,
        dark: state.dark,
        sound: state.sound,
        savedAt: state.savedAt,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<State> | undefined;
        const matches =
          saved?.matches?.filter(
            (match) => matchSchema.safeParse(match).success,
          ) ?? [];
        return {
          ...current,
          ...saved,
          matches,
          activeId: matches.some((match) => match.id === saved?.activeId)
            ? saved!.activeId!
            : (matches[0]?.id ?? ""),
        };
      },
    },
  ),
);

export async function initializeStore() {
  await useMatchStore.persist.rehydrate();
  if (!useMatchStore.getState().matches.length)
    useMatchStore.getState().addMatch(createDemo());
}
