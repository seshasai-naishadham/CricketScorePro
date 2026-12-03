import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemo } from "./demo";
import { statsFor } from "./scoring";
import { useMatchStore } from "./store";

let values: Map<string, string>;
beforeEach(() => {
  values = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const demo = createDemo();
  useMatchStore.setState({
    matches: [demo],
    activeId: demo.id,
    error: null,
    savedAt: null,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("per-ball persistence", () => {
  it("persists team roles, opening selections and keeper changes through backup import", () => {
    const match = createDemo();
    match.innings[0].deliveries = [];
    match.teams[0].captainId = "m4";
    match.teams[1].keeperId = "s5";
    useMatchStore.getState().addMatch(match);
    useMatchStore
      .getState()
      .setOpeners({ strikerId: "m4", nonStrikerId: "m7" });
    useMatchStore.getState().setKeeper("s6");
    const saved = JSON.parse(values.get("cricketscore-pro-v1")!).state
      .matches[0];
    useMatchStore.getState().importMatch(saved);
    const restored = useMatchStore.getState().matches[0];
    expect(restored.teams[0].captainId).toBe("m4");
    expect(restored.teams[1].keeperId).toBe("s5");
    expect(restored.innings[0].currentKeeperId).toBe("s6");
    expect(statsFor(restored).strikerId).toBe("m4");
    expect(statsFor(restored).nonStrikerId).toBe("m7");
  });
  it("starts a chase with the selected opening batters", () => {
    useMatchStore.getState().endInnings();
    useMatchStore
      .getState()
      .startChase({ strikerId: "s4", nonStrikerId: "s7" });
    const match = useMatchStore.getState().matches[0];
    expect(match.status).toBe("live");
    expect(statsFor(match).strikerId).toBe("s4");
    expect(statsFor(match).nonStrikerId).toBe("s7");
    expect(match.innings).toHaveLength(2);
  });
  it("autosaves strike switches and preserves them through validated backup import", () => {
    const before = statsFor(useMatchStore.getState().matches[0]);
    useMatchStore.getState().switchStrike();
    const saved = JSON.parse(values.get("cricketscore-pro-v1")!);
    expect(statsFor(saved.state.matches[0]).strikerId).toBe(
      before.nonStrikerId,
    );
    useMatchStore.getState().importMatch(saved.state.matches[0]);
    expect(statsFor(useMatchStore.getState().matches[0]).strikerId).toBe(
      before.nonStrikerId,
    );
    useMatchStore.getState().undo();
    expect(statsFor(useMatchStore.getState().matches[0])).toEqual(before);
  });
  it("saves every delivery synchronously and completely undoes it", () => {
    const before = statsFor(useMatchStore.getState().matches[0]);
    useMatchStore.getState().score({ runs: 4 });
    const saved = JSON.parse(values.get("cricketscore-pro-v1")!);
    expect(statsFor(saved.state.matches[0]).runs).toBe(before.runs + 4);
    useMatchStore.getState().undo();
    expect(statsFor(useMatchStore.getState().matches[0])).toEqual(before);
  });
  it("reports storage failure without recursive save loops, including later deliveries", async () => {
    const failure = vi.fn(() => {
      throw new Error("Quota exceeded");
    });
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: failure,
      removeItem: () => {},
    });
    useMatchStore.getState().score({ runs: 1 });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(useMatchStore.getState().error).toContain("storage is full");
    expect(useMatchStore.getState().savedAt).toBeNull();
    useMatchStore.getState().score({ runs: 1 });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(useMatchStore.getState().error).toContain("storage is full");
    expect(failure.mock.calls.length).toBeLessThan(8);
  });
  it("rejects malformed imported match backups", () => {
    expect(() =>
      useMatchStore.getState().importMatch({ name: "Invalid" }),
    ).toThrow();
    expect(useMatchStore.getState().matches).toHaveLength(1);
  });
});
