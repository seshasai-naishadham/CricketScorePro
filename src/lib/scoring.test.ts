import { describe, expect, it } from "vitest";
import {
  createInnings,
  changeKeeper,
  currentOver,
  inningsInsights,
  matchResult,
  recordBall,
  statsFor,
  setOpeningBatters,
  isNotOut,
  playerLabel,
  switchStrike,
  undoBall,
} from "./scoring";
import type { BallInput, Match, Team } from "./types";

const team = (id: string): Team => ({
  id,
  name: `Team ${id}`,
  shortName: id,
  players: Array.from({ length: 11 }, (_, index) => ({
    id: `${id}${index}`,
    name: `Player ${index}`,
  })),
});
const makeMatch = (overs = 20): Match => {
  const teams: [Team, Team] = [team("A"), team("B")];
  return {
    id: crypto.randomUUID(),
    name: "Test match",
    date: "2026-12-02",
    venue: "Test ground",
    overs,
    teams,
    tossWinnerId: "A",
    tossDecision: "bat",
    innings: [createInnings(...teams)],
    status: "live",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};
const score = (inputs: BallInput[]) => inputs.reduce(recordBall, makeMatch());

describe("match insights", () => {
  it("includes extras and partial overs in partnerships and run rate", () => {
    const match = score([
      { runs: 4 },
      { runs: 1, extra: "wide" },
      { runs: 0, dismissal: "Bowled", incomingId: "A2" },
      { runs: 2 },
    ]);
    const insights = inningsInsights(match.innings[0]);
    expect(insights.overs).toEqual([{ runs: 8, score: 8, balls: 3, rate: 16 }]);
    expect(insights.partnerships.map(({ runs, balls, ended }) => ({ runs, balls, ended }))).toEqual([
      { runs: 6, balls: 2, ended: true },
      { runs: 2, balls: 1, ended: false },
    ]);
    expect(insights.partnerships.map(({ startScore, startWickets, endScore, endWickets }) =>
      [startScore, startWickets, endScore, endWickets])).toEqual([[0, 0, 6, 1], [6, 1, 8, 1]]);
    expect(insights.wickets).toEqual([{ score: 6, balls: 2, overIndex: 0, playerId: "A1", number: 1 }]);
  });
  it("places wickets on illegal deliveries in the correct over without counting retirements", () => {
    let match = score(Array.from({ length: 6 }, () => ({ runs: 0 })));
    match.innings[0].currentBowlerId = "B1";
    match = recordBall(match, { runs: 1, extra: "wide", dismissal: "Run Out", incomingId: "A2" });
    match = recordBall(match, { runs: 0, dismissal: "Retired Hurt", incomingId: "A3" });
    const insights = inningsInsights(match.innings[0]);
    expect(insights.wickets).toEqual([{ score: 2, balls: 6, overIndex: 1, playerId: "A1", number: 1 }]);
    expect(insights.partnerships.at(-1)).toMatchObject({ startScore: 2, startWickets: 1, endScore: 2, endWickets: 1 });
  });
});

describe("innings lineups and roles", () => {
  it("formats captain and keeper markers without changing unassigned names", () => {
    const match = makeMatch();
    match.teams[0].captainId = "A4";
    match.teams[0].keeperId = "A7";
    expect(playerLabel(match, "A0")).toBe("Player 0");
    expect(playerLabel(match, "A4")).toBe("Player 4 (C)");
    expect(playerLabel(match, "A7")).toBe("Player 7 (+)");
    match.teams[0].keeperId = "A4";
    expect(playerLabel(match, "A4")).toBe("Player 4 (C) (+)");
  });
  it("moves the keeper marker to the current keeper after a mid-match change", () => {
    const match = makeMatch();
    match.teams[1].keeperId = "B4";
    expect(playerLabel(match, "B4")).toBe("Player 4 (+)");
    const changed = changeKeeper(match, "B6");
    expect(playerLabel(changed, "B4")).toBe("Player 4");
    expect(playerLabel(changed, "B6")).toBe("Player 6 (+)");
  });
  it("starts with the explicitly selected opening pair", () => {
    const match = makeMatch();
    match.innings[0] = createInnings(match.teams[0], match.teams[1], {
      strikerId: "A4",
      nonStrikerId: "A7",
    });
    expect([statsFor(match).strikerId, statsFor(match).nonStrikerId]).toEqual([
      "A4",
      "A7",
    ]);
    expect(
      statsFor(recordBall(match, { runs: 4 })).batters.find(
        (batter) => batter.playerId === "A4",
      )?.runs,
    ).toBe(4);
  });
  it("rejects duplicate, opposing, and substitute opening batters", () => {
    const match = makeMatch();
    match.teams[0].players.push({
      id: "sub",
      name: "Substitute",
      substitute: true,
    });
    for (const nonStrikerId of ["A4", "B0", "sub", ""]) {
      expect(() =>
        createInnings(match.teams[0], match.teams[1], {
          strikerId: "A4",
          nonStrikerId,
        }),
      ).toThrow("different opening batters");
    }
  });
  it("allows changing openers before play but not after a delivery", () => {
    const selected = setOpeningBatters(makeMatch(), {
      strikerId: "A3",
      nonStrikerId: "A5",
    });
    expect(statsFor(selected).strikerId).toBe("A3");
    expect(() =>
      setOpeningBatters(recordBall(selected, { runs: 0 }), {
        strikerId: "A0",
        nonStrikerId: "A1",
      }),
    ).toThrow("before the first delivery");
  });
  it("uses the assigned keeper and allows a mid-over replacement without changing statistics", () => {
    const match = makeMatch();
    match.teams[1].keeperId = "B0";
    match.innings[0] = createInnings(match.teams[0], match.teams[1]);
    expect(match.innings[0].currentKeeperId).toBe("B0");
    expect(match.innings[0].currentBowlerId).not.toBe("B0");
    const started = recordBall(match, { runs: 1 });
    const changed = changeKeeper(started, "B4");
    expect(changed.innings[0].currentKeeperId).toBe("B4");
    expect(statsFor(changed)).toEqual(statsFor(started));
    expect(() => changeKeeper(started, "A0")).toThrow("fielding playing XI");
    expect(() =>
      changeKeeper(started, started.innings[0].currentBowlerId),
    ).toThrow("current bowler");
  });
  it("identifies not-out batters without highlighting dismissed or unplayed players", () => {
    const stats = statsFor(
      score([{ runs: 0, dismissal: "Bowled", incomingId: "A2" }]),
    );
    expect(
      stats.batters.filter(isNotOut).map((batter) => batter.playerId),
    ).toEqual(["A1", "A2"]);
  });
});

describe("manual strike switches", () => {
  it("switches the opening batters without recording a delivery or changing statistics", () => {
    const match = makeMatch();
    const before = statsFor(match);
    const changed = switchStrike(match);
    expect(statsFor(changed)).toEqual({
      ...before,
      strikerId: before.nonStrikerId,
      nonStrikerId: before.strikerId,
    });
    expect(changed.innings[0].deliveries).toHaveLength(0);
    expect(statsFor(switchStrike(changed))).toEqual(before);
    expect(statsFor(undoBall(changed))).toEqual(before);
  });

  it("credits the next ball to the switched striker and restores the switch on ball undo", () => {
    const before = score([{ runs: 4 }]);
    const switched = switchStrike(before);
    const after = recordBall(switched, { runs: 1 });
    expect(after.innings[0].deliveries.at(-1)?.strikerId).toBe(
      statsFor(before).nonStrikerId,
    );
    expect(
      statsFor(after).batters.find(
        (batter) => batter.playerId === statsFor(before).nonStrikerId,
      )?.runs,
    ).toBe(1);
    expect(statsFor(undoBall(after))).toEqual(statsFor(switched));
    expect(statsFor(undoBall(undoBall(after)))).toEqual(statsFor(before));
  });

  it("preserves a switch through serialization and over-end rotation", () => {
    let match = score(Array.from({ length: 5 }, () => ({ runs: 0 })));
    match = JSON.parse(JSON.stringify(switchStrike(match)));
    const striker = statsFor(match).strikerId;
    match = recordBall(match, { runs: 0 });
    expect(statsFor(match).nonStrikerId).toBe(striker);
    expect(statsFor(match).balls).toBe(6);
  });

  it("rejects switching strike in a closed match", () => {
    const match = makeMatch();
    match.status = "complete";
    expect(() => switchStrike(match)).toThrow("closed");
  });
});

describe("delivery scoring", () => {
  it("records a boundary in a single event", () => {
    const stats = statsFor(score([{ runs: 4 }]));
    expect([
      stats.runs,
      stats.balls,
      stats.batters[0].fours,
      stats.bowlers[0].runs,
    ]).toEqual([4, 1, 1, 4]);
  });
  it("does not consume legal balls for wides or no balls", () => {
    const stats = statsFor(
      score([
        { runs: 0, extra: "wide" },
        { runs: 4, extra: "noBall" },
      ]),
    );
    expect([
      stats.runs,
      stats.balls,
      stats.batters[0].runs,
      stats.batters[0].balls,
    ]).toEqual([6, 0, 4, 1]);
    expect(stats.extras).toEqual({ wide: 1, noBall: 1, bye: 0, legBye: 0 });
  });
  it("does not charge byes and leg byes to the bowler", () => {
    const stats = statsFor(
      score([
        { runs: 2, extra: "bye" },
        { runs: 4, extra: "legBye" },
      ]),
    );
    expect([stats.runs, stats.bowlers[0].runs, stats.batters[0].runs]).toEqual([
      6, 0, 0,
    ]);
  });
  it("rotates strike and requires a new bowler after six balls", () => {
    let match = score([{ runs: 1 }]);
    expect(statsFor(match).strikerId).toBe("A1");
    for (let index = 0; index < 5; index++)
      match = recordBall(match, { runs: 0 });
    expect(statsFor(match).strikerId).toBe("A0");
    expect(() => recordBall(match, { runs: 0 })).toThrow("different bowler");
  });
  it("restores every statistic and strike on undo", () => {
    const before = score([{ runs: 4 }, { runs: 1 }]);
    const after = recordBall(before, {
      runs: 0,
      dismissal: "Caught",
      fielderId: "B2",
      incomingId: "A2",
    });
    expect(statsFor(after).wickets).toBe(1);
    expect(statsFor(undoBall(after))).toEqual(statsFor(before));
  });
  it("does not award run-out wickets to the bowler", () => {
    const stats = statsFor(
      score([
        { runs: 0, dismissal: "Run Out", dismissedId: "A1", incomingId: "A2" },
      ]),
    );
    expect([stats.wickets, stats.bowlers[0].wickets]).toEqual([1, 0]);
    expect(stats.nonStrikerId).toBe("A2");
  });
  it("treats retired hurt as a non-ball, non-wicket event", () => {
    const stats = statsFor(
      score([{ runs: 0, dismissal: "Retired Hurt", incomingId: "A2" }]),
    );
    expect([
      stats.wickets,
      stats.balls,
      stats.batters[0].balls,
      stats.strikerId,
    ]).toEqual([0, 0, 0, "A2"]);
  });
  it("records maidens and over history", () => {
    const match = score(Array.from({ length: 6 }, () => ({ runs: 0 })));
    expect(statsFor(match).bowlers[0].maidens).toBe(1);
    expect(currentOver(match.innings[0])[0]).toHaveLength(6);
  });
  it("closes on overs complete and reopens on undo", () => {
    let match = makeMatch(1);
    for (let index = 0; index < 6; index++)
      match = recordBall(match, { runs: 1 });
    expect(match.status).toBe("break");
    expect(undoBall(match).status).toBe("live");
  });
  it("detects a successful chase", () => {
    let match = makeMatch();
    match = recordBall(match, { runs: 4 });
    match.innings.push(createInnings(match.teams[1], match.teams[0]));
    match = recordBall(match, { runs: 6 });
    expect(match.status).toBe("complete");
    expect(matchResult(match)).toBe("Team B won by 10 wickets");
  });
  it("detects ties and runs victories", () => {
    const match = makeMatch(1);
    match.innings.push(createInnings(match.teams[1], match.teams[0]));
    match.status = "complete";
    expect(matchResult(match)).toBe("Match tied");
    match.innings[0].deliveries.push({
      id: "ball",
      runs: 4,
      strikerId: "A0",
      nonStrikerId: "A1",
      bowlerId: "B0",
      timestamp: "2026-12-02",
    });
    expect(matchResult(match)).toBe("Team A won by 4 runs");
  });
  it("rejects illegal no-ball dismissals", () => {
    expect(() =>
      recordBall(makeMatch(), {
        runs: 0,
        extra: "noBall",
        dismissal: "Bowled",
        incomingId: "A2",
      }),
    ).toThrow("no ball");
  });
  it("keeps a free hit through a wide and consumes it on a legal delivery", () => {
    let match = score([
      { runs: 0, extra: "noBall" },
      { runs: 0, extra: "wide" },
    ]);
    expect(() =>
      recordBall(match, { runs: 0, dismissal: "Bowled", incomingId: "A2" }),
    ).toThrow("Free hit");
    match = recordBall(match, { runs: 0 });
    expect(
      statsFor(
        recordBall(match, { runs: 0, dismissal: "Bowled", incomingId: "A2" }),
      ).wickets,
    ).toBe(1);
  });
  it("splits no-ball byes without charging them to the batter or bowler", () => {
    const stats = statsFor(
      score([{ runs: 2, extra: "noBall", noBallExtra: "bye" }]),
    );
    expect([stats.runs, stats.batters[0].runs, stats.bowlers[0].runs]).toEqual([
      3, 0, 1,
    ]);
    expect(stats.extras).toEqual({ wide: 0, noBall: 1, bye: 2, legBye: 0 });
  });
  it("handles a full 50-over innings and keeps each delivery below 100ms", () => {
    let match = makeMatch(50);
    let slowest = 0;
    for (let index = 0; index < 300; index++) {
      match.innings[0].currentBowlerId = `B${Math.floor(index / 6) % 5}`;
      const start = performance.now();
      match = recordBall(match, { runs: index % 7 });
      slowest = Math.max(slowest, performance.now() - start);
    }
    expect(statsFor(match).balls).toBe(300);
    expect(match.status).toBe("break");
    expect(slowest).toBeLessThan(100);
  });
  it("detects ten wickets as all out", () => {
    let match = makeMatch();
    for (let index = 0; index < 10; index++) {
      if (index === 6) match.innings[0].currentBowlerId = "B1";
      const stats = statsFor(match);
      const incomingId = stats.batters.find(
        (batter) => !batter.appeared,
      )?.playerId;
      match = recordBall(match, {
        runs: 0,
        dismissal: "Bowled",
        incomingId: stats.wickets < 9 ? incomingId : undefined,
      });
    }
    expect(statsFor(match).wickets).toBe(10);
    expect(match.status).toBe("break");
  });
});
