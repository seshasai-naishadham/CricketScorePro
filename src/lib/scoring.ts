import type {
  BallInput,
  BatterStats,
  BowlerStats,
  Delivery,
  Innings,
  InningsStats,
  Match,
  OpeningBatters,
  Team,
} from "./types";

export const oversLabel = (balls: number) =>
  `${Math.floor(balls / 6)}.${balls % 6}`;
export const rate = (runs: number, balls: number) =>
  balls > 0 ? ((runs * 6) / balls).toFixed(2) : "0.00";
export const strikeRate = (runs: number, balls: number) =>
  balls > 0 ? ((runs * 100) / balls).toFixed(1) : "0.0";
export const isLegal = (ball: BallInput) =>
  ball.extra !== "wide" &&
  ball.extra !== "noBall" &&
  ball.dismissal !== "Retired Hurt";
export const ballTotal = (ball: BallInput) =>
  ball.runs + (ball.extra === "wide" || ball.extra === "noBall" ? 1 : 0);
export const ballLabel = (ball: BallInput) =>
  ball.dismissal === "Retired Hurt"
    ? "RH"
    : ball.dismissal
      ? "W"
      : ball.extra === "wide"
        ? `${ballTotal(ball) > 1 ? ballTotal(ball) : ""}wd`
        : ball.extra === "noBall"
          ? `${ball.runs || ""}nb`
          : ball.extra === "bye"
            ? `${ball.runs}b`
            : ball.extra === "legBye"
              ? `${ball.runs}lb`
              : String(ball.runs);
export const playingXI = (team: Team) =>
  team.players.filter((player) => !player.substitute);
export const playerName = (match: Match, id?: string) =>
  match.teams.flatMap((team) => team.players).find((player) => player.id === id)
    ?.name ?? "Unknown player";
export function playerLabel(match: Match, id: string) {
  const team = match.teams.find((team) =>
    team.players.some((player) => player.id === id),
  );
  const keeperId =
    match.innings.filter((innings) => innings.bowlingTeamId === team?.id).at(-1)
      ?.currentKeeperId ?? team?.keeperId;
  return `${playerName(match, id)}${team?.captainId === id ? " (C)" : ""}${keeperId === id ? " (+)" : ""}`;
}
export const teamById = (match: Match, id: string) =>
  match.teams.find((team) => team.id === id)!;
export function isFreeHit(innings: Innings) {
  for (let index = innings.deliveries.length - 1; index >= 0; index--) {
    const ball = innings.deliveries[index];
    if (ball.dismissal === "Retired Hurt" || ball.extra === "wide") continue;
    return ball.extra === "noBall";
  }
  return false;
}

export function calculateInnings(
  innings: Innings,
  battingTeam: Team,
): InningsStats {
  const batters = new Map<string, BatterStats>(
    playingXI(battingTeam).map((player) => [
      player.id,
      {
        playerId: player.id,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        appeared: false,
      },
    ]),
  );
  const bowlers = new Map<string, BowlerStats>();
  const extras = { wide: 0, noBall: 0, bye: 0, legBye: 0 };
  const fallOfWickets: InningsStats["fallOfWickets"] = [];
  const overRuns: number[] = [];
  const overConceded = new Map<string, { runs: number; legal: number }>();
  let runs = 0;
  let wickets = 0;
  let balls = 0;
  let strikerId = innings.openingStrikerId;
  let nonStrikerId = innings.openingNonStrikerId;
  let partnership = { runs: 0, balls: 0 };
  for (const id of [strikerId, nonStrikerId]) {
    const batter = batters.get(id);
    if (batter) batter.appeared = true;
  }
  for (const ball of innings.deliveries) {
    const batter = batters.get(ball.strikerId);
    const retired = ball.dismissal === "Retired Hurt";
    const legal = isLegal(ball);
    const total = ballTotal(ball);
    const batRuns =
      !ball.extra || (ball.extra === "noBall" && !ball.noBallExtra)
        ? ball.runs
        : 0;
    const conceded =
      ball.extra === "bye" || ball.extra === "legBye"
        ? 0
        : ball.extra === "noBall" && ball.noBallExtra
          ? 1
          : total;
    const overIndex = Math.floor(balls / 6);
    if (!bowlers.has(ball.bowlerId) && !retired)
      bowlers.set(ball.bowlerId, {
        playerId: ball.bowlerId,
        balls: 0,
        maidens: 0,
        runs: 0,
        wickets: 0,
        dots: 0,
      });
    const bowler = bowlers.get(ball.bowlerId);
    if (!retired) {
      runs += total;
      partnership.runs += total;
      if (legal) {
        balls++;
        partnership.balls++;
      }
      overRuns[overIndex] = (overRuns[overIndex] ?? 0) + total;
      if (ball.extra) extras[ball.extra] += ball.extra === "noBall" ? 1 : total;
      if (ball.extra === "noBall" && ball.noBallExtra)
        extras[ball.noBallExtra] += ball.runs;
      if (batter) {
        batter.appeared = true;
        batter.runs += batRuns;
        if (ball.extra !== "wide") batter.balls++;
        if (batRuns === 4) batter.fours++;
        if (batRuns === 6) batter.sixes++;
      }
      if (bowler) {
        bowler.runs += conceded;
        if (legal) bowler.balls++;
        if (legal && total === 0) bowler.dots++;
        const key = `${overIndex}:${ball.bowlerId}`;
        const figures = overConceded.get(key) ?? { runs: 0, legal: 0 };
        figures.runs += conceded;
        figures.legal += Number(legal);
        overConceded.set(key, figures);
        if (figures.legal === 6 && figures.runs === 0) bowler.maidens++;
      }
    }
    strikerId = ball.strikerId;
    nonStrikerId = ball.nonStrikerId;
    if (ball.dismissal) {
      const dismissedId = ball.dismissedId ?? strikerId;
      const dismissed = batters.get(dismissedId);
      if (dismissed) {
        dismissed.dismissal = ball.dismissal;
        dismissed.bowlerId = ball.bowlerId;
        dismissed.fielderId = ball.fielderId;
      }
      if (!retired) {
        wickets++;
        fallOfWickets.push({
          score: runs,
          wicket: wickets,
          balls,
          playerId: dismissedId,
        });
        if (bowler && ball.dismissal !== "Run Out") bowler.wickets++;
        partnership = { runs: 0, balls: 0 };
      }
      if (ball.incomingId) {
        if (dismissedId === strikerId) strikerId = ball.incomingId;
        else nonStrikerId = ball.incomingId;
        const incoming = batters.get(ball.incomingId);
        if (incoming) {
          incoming.appeared = true;
          if (incoming.dismissal === "Retired Hurt") {
            incoming.dismissal = undefined;
            incoming.bowlerId = undefined;
            incoming.fielderId = undefined;
          }
        }
      }
    }
    const completedRuns = ball.completedRuns ?? ball.runs;
    if (!retired && completedRuns % 2 === 1)
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
    if (legal && balls % 6 === 0)
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
  }
  if (innings.strikeSwaps?.includes(innings.deliveries.length))
    [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
  return {
    runs,
    wickets,
    balls,
    extras,
    batters: [...batters.values()],
    bowlers: [...bowlers.values()],
    strikerId,
    nonStrikerId,
    partnership,
    fallOfWickets,
    overRuns,
  };
}

export function statsFor(match: Match, index = match.innings.length - 1) {
  const innings = match.innings[index];
  return calculateInnings(innings, teamById(match, innings.battingTeamId));
}

export function inningsFinished(
  match: Match,
  index = match.innings.length - 1,
) {
  const innings = match.innings[index];
  const stats = statsFor(match, index);
  return (
    innings.closed ||
    innings.declared ||
    stats.wickets >= 10 ||
    stats.balls >= match.overs * 6 ||
    (index === 1 && stats.runs > statsFor(match, 0).runs)
  );
}

export function createInnings(
  batting: Team,
  bowling: Team,
  openers?: OpeningBatters,
): Innings {
  const pair = openers ?? {
    strikerId: playingXI(batting)[0].id,
    nonStrikerId: playingXI(batting)[1].id,
  };
  if (
    pair.strikerId === pair.nonStrikerId ||
    ![pair.strikerId, pair.nonStrikerId].every((id) =>
      playingXI(batting).some((player) => player.id === id),
    )
  )
    throw new Error(
      "Choose two different opening batters from the playing XI.",
    );
  return {
    battingTeamId: batting.id,
    bowlingTeamId: bowling.id,
    openingStrikerId: pair.strikerId,
    openingNonStrikerId: pair.nonStrikerId,
    currentBowlerId: playingXI(bowling).find(
      (player) => player.id !== bowling.keeperId,
    )!.id,
    currentKeeperId: bowling.keeperId,
    deliveries: [],
    declared: false,
    closed: false,
  };
}

export function setOpeningBatters(
  match: Match,
  openers: OpeningBatters,
): Match {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  if (match.status !== "live" || innings.deliveries.length)
    throw new Error(
      "Opening batters can only be selected before the first delivery.",
    );
  const selected = createInnings(
    teamById(match, innings.battingTeamId),
    teamById(match, innings.bowlingTeamId),
    openers,
  );
  return {
    ...match,
    updatedAt: new Date().toISOString(),
    innings: match.innings.map((item, position) =>
      position === index
        ? {
            ...item,
            openingStrikerId: selected.openingStrikerId,
            openingNonStrikerId: selected.openingNonStrikerId,
            strikeSwaps: [],
          }
        : item,
    ),
  };
}

export function changeKeeper(match: Match, keeperId: string): Match {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  if (match.status !== "live")
    throw new Error("The keeper can only change during a live innings.");
  if (
    !playingXI(teamById(match, innings.bowlingTeamId)).some(
      (player) => player.id === keeperId,
    )
  )
    throw new Error("Choose a keeper from the fielding playing XI.");
  if (keeperId === innings.currentBowlerId)
    throw new Error("The current bowler cannot also be the keeper.");
  return {
    ...match,
    updatedAt: new Date().toISOString(),
    innings: match.innings.map((item, position) =>
      position === index ? { ...item, currentKeeperId: keeperId } : item,
    ),
  };
}

export const isNotOut = (batter: BatterStats) =>
  batter.appeared && !batter.dismissal;

export function recordBall(match: Match, input: BallInput): Match {
  if (match.status !== "live" || inningsFinished(match))
    throw new Error("This innings is closed.");
  if (!Number.isInteger(input.runs) || input.runs < 0 || input.runs > 6)
    throw new Error("Runs must be between 0 and 6.");
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  const stats = statsFor(match);
  if (
    input.dismissal &&
    isFreeHit(innings) &&
    !["Run Out", "Retired Hurt"].includes(input.dismissal)
  )
    throw new Error("Free hit: only a run out can be recorded.");
  if (
    input.dismissal &&
    ![stats.strikerId, stats.nonStrikerId].includes(
      input.dismissedId ?? stats.strikerId,
    )
  )
    throw new Error("The dismissed player must be at the crease.");
  if (input.dismissal && stats.wickets < 9 && !input.incomingId)
    throw new Error("Choose the incoming batter.");
  if (
    input.incomingId &&
    (!stats.batters.some(
      (batter) =>
        batter.playerId === input.incomingId &&
        (!batter.appeared || batter.dismissal === "Retired Hurt"),
    ) ||
      [stats.strikerId, stats.nonStrikerId].includes(input.incomingId))
  )
    throw new Error("Choose an available incoming batter.");
  if (
    (stats.bowlers.find((bowler) => bowler.playerId === innings.currentBowlerId)
      ?.balls ?? 0) >=
      Math.ceil(match.overs / 5) * 6 &&
    input.dismissal !== "Retired Hurt"
  )
    throw new Error(
      "This bowler has reached their overs limit. Select another bowler.",
    );
  if (
    input.extra === "noBall" &&
    input.dismissal &&
    !["Run Out", "Retired Hurt"].includes(input.dismissal)
  )
    throw new Error("Only a run out can be recorded off a no ball.");
  if (
    input.extra === "wide" &&
    input.dismissal &&
    !["Run Out", "Stumped", "Hit Wicket"].includes(input.dismissal)
  )
    throw new Error("This dismissal is not possible off a wide.");
  const previous = innings.deliveries.filter(isLegal);
  const previousOverLastBall = previous[Math.floor(stats.balls / 6) * 6 - 1];
  if (
    stats.balls > 0 &&
    stats.balls % 6 === 0 &&
    previousOverLastBall?.bowlerId === innings.currentBowlerId &&
    input.dismissal !== "Retired Hurt"
  )
    throw new Error("Select a different bowler for the new over.");
  const delivery: Delivery = {
    ...input,
    id: crypto.randomUUID(),
    strikerId: stats.strikerId,
    nonStrikerId: stats.nonStrikerId,
    bowlerId: innings.currentBowlerId,
    timestamp: new Date().toISOString(),
  };
  const updated = {
    ...match,
    innings: match.innings.map((item, position) =>
      position === index
        ? { ...item, deliveries: [...item.deliveries, delivery] }
        : item,
    ),
    updatedAt: new Date().toISOString(),
  };
  if (inningsFinished(updated))
    updated.status = index === 0 ? "break" : "complete";
  return updated;
}

export function switchStrike(match: Match): Match {
  if (match.status !== "live" || inningsFinished(match))
    throw new Error("This innings is closed.");
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  const position = innings.deliveries.length;
  const swaps = innings.strikeSwaps ?? [];
  return {
    ...match,
    updatedAt: new Date().toISOString(),
    innings: match.innings.map((item, inningsIndex) =>
      inningsIndex === index
        ? {
            ...item,
            strikeSwaps: swaps.includes(position)
              ? swaps.filter((offset) => offset !== position)
              : [...swaps, position],
          }
        : item,
    ),
  };
}

export function undoBall(match: Match): Match {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  if (innings.strikeSwaps?.includes(innings.deliveries.length))
    return {
      ...match,
      updatedAt: new Date().toISOString(),
      innings: match.innings.map((item, position) =>
        position === index
          ? {
              ...item,
              strikeSwaps: item.strikeSwaps?.filter(
                (offset) => offset !== item.deliveries.length,
              ),
            }
          : item,
      ),
    };
  if (!innings.deliveries.length) return match;
  return {
    ...match,
    status: "live",
    noResult: false,
    updatedAt: new Date().toISOString(),
    innings: match.innings.map((item, position) =>
      position === index
        ? {
            ...item,
            deliveries: item.deliveries.slice(0, -1),
            declared: false,
            closed: false,
            currentBowlerId: item.deliveries.at(-1)!.bowlerId,
          }
        : item,
    ),
  };
}

export function matchResult(match: Match) {
  if (match.noResult) return "Match abandoned - no result";
  if (match.innings.length < 2 || match.status !== "complete")
    return "Match in progress";
  const first = statsFor(match, 0);
  const second = statsFor(match, 1);
  const chasing = teamById(match, match.innings[1].battingTeamId);
  const defending = teamById(match, match.innings[0].battingTeamId);
  if (second.runs > first.runs)
    return `${chasing.name} won by ${10 - second.wickets} wicket${10 - second.wickets === 1 ? "" : "s"}`;
  if (second.runs === first.runs) return "Match tied";
  return `${defending.name} won by ${first.runs - second.runs} run${first.runs - second.runs === 1 ? "" : "s"}`;
}

export function currentOver(innings: Innings) {
  const result: Delivery[][] = [[]];
  let legal = 0;
  for (const ball of innings.deliveries) {
    if (ball.dismissal === "Retired Hurt") continue;
    if (legal === 6) {
      result.push([]);
      legal = 0;
    }
    result[result.length - 1].push(ball);
    if (isLegal(ball)) legal++;
  }
  return result;
}

export function inningsInsights(innings: Innings) {
  let score = 0;
  let legalBalls = 0;
  const overs = currentOver(innings).filter((over) => over.length).map((over) => {
    const runs = over.reduce((total, ball) => total + ballTotal(ball), 0);
    score += runs;
    legalBalls += over.filter(isLegal).length;
    return { runs, score, balls: legalBalls, rate: legalBalls ? score * 6 / legalBalls : 0 };
  });
  const partnerships: {
    players: [string, string]; runs: number; balls: number; ended: boolean;
    startScore: number; startWickets: number; endScore: number; endWickets: number;
  }[] = [];
  const wickets: { score: number; balls: number; overIndex: number; playerId: string; number: number }[] = [];
  const worm: { score: number; balls: number }[] = [];
  score = 0;
  legalBalls = 0;
  let wicketCount = 0;
  for (const ball of innings.deliveries) {
    const players: [string, string] = [ball.strikerId, ball.nonStrikerId];
    let partnership = partnerships.at(-1);
    if (!partnership || partnership.ended || !players.every((id) => partnership!.players.includes(id))) {
      partnership = {
        players, runs: 0, balls: 0, ended: false,
        startScore: score, startWickets: wicketCount, endScore: score, endWickets: wicketCount,
      };
      partnerships.push(partnership);
    }
    if (ball.dismissal !== "Retired Hurt") {
      const overIndex = Math.floor(legalBalls / 6);
      const runs = ballTotal(ball);
      score += runs;
      legalBalls += Number(isLegal(ball));
      partnership.runs += runs;
      partnership.balls += Number(isLegal(ball));
      if (ball.dismissal) {
        wicketCount++;
        wickets.push({ score, balls: legalBalls, overIndex, playerId: ball.dismissedId ?? ball.strikerId, number: wicketCount });
      }
      worm.push({ score, balls: legalBalls });
    }
    partnership.endScore = score;
    partnership.endWickets = wicketCount;
    if (ball.dismissal) partnership.ended = true;
  }
  return { overs, partnerships, wickets, worm };
}
