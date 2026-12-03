"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Flag,
  History,
  MoreHorizontal,
  Shield,
  Target,
  TrendingUp,
  Trophy,
  Undo2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useMatchStore } from "@/lib/store";
import {
  ballLabel,
  ballTotal,
  currentOver,
  isFreeHit,
  isLegal,
  isNotOut,
  matchResult,
  oversLabel,
  playerName,
  playerLabel,
  playingXI,
  rate,
  statsFor,
  strikeRate,
  teamById,
} from "@/lib/scoring";
import type {
  BallInput,
  Dismissal,
  Extra,
  Match,
  OpeningBatters,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { OpeningBattersFields } from "./opening-batters";
import { MatchInsights } from "./match-insights";

type Tab = "live" | "scorecard" | "squads" | "insights" | "history" | "info";

export function LiveScoring({
  match,
  onExport,
}: {
  match: Match;
  onExport: () => void;
}) {
  const [tab, setTab] = useState<Tab>("live");
  const [inningsTab, setInningsTab] = useState(match.innings.length - 1);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState<Extra | null>(null);
  const [endOpen, setEndOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dismissal, setDismissal] = useState<Dismissal>("Bowled");
  const [fielder, setFielder] = useState("");
  const [dismissedEnd, setDismissedEnd] = useState("striker");
  const [nextBatter, setNextBatter] = useState("");
  const [wicketRuns, setWicketRuns] = useState(0);
  const [extraRuns, setExtraRuns] = useState(1);
  const [noBallCredit, setNoBallCredit] = useState<"bat" | "bye" | "legBye">(
    "bat",
  );
  const [wicketExtra, setWicketExtra] = useState<"none" | "wide" | "noBall">(
    "none",
  );
  const [formError, setFormError] = useState("");
  const [openersMode, setOpenersMode] = useState<"current" | "chase" | null>(
    null,
  );
  const [selectedOpeners, setSelectedOpeners] = useState<OpeningBatters>({
    strikerId: "",
    nonStrikerId: "",
  });
  const store = useMatchStore();
  const innings = match.innings.at(-1)!;
  const stats = statsFor(match);
  const batting = teamById(match, innings.battingTeamId);
  const bowling = teamById(match, innings.bowlingTeamId);
  const overs = currentOver(innings);
  const latestOver = overs.at(-1)!;
  const live = match.status === "live";
  const pendingStrikeSwitch =
    innings.strikeSwaps?.includes(innings.deliveries.length) ?? false;
  const target =
    match.innings.length === 2 ? statsFor(match, 0).runs + 1 : null;
  const remaining = match.overs * 6 - stats.balls;
  const currentBatters = [stats.strikerId, stats.nonStrikerId]
    .map((id) => stats.batters.find((batter) => batter.playerId === id)!)
    .filter(Boolean);
  const nextBatters = stats.batters
    .filter((batter) => !batter.appeared || batter.dismissal === "Retired Hurt")
    .filter(
      (batter) =>
        batter.playerId !== stats.strikerId &&
        batter.playerId !== stats.nonStrikerId,
    );
  const previousLegal = innings.deliveries.filter(isLegal);
  const needsBowler =
    stats.balls > 0 &&
    stats.balls % 6 === 0 &&
    previousLegal.at(-1)?.bowlerId === innings.currentBowlerId;
  const changeAllowed = stats.balls % 6 === 0;
  const displayInningsIndex = Math.min(inningsTab, match.innings.length - 1);
  const displayStats = statsFor(match, displayInningsIndex);
  const openingTeam = openersMode === "chase" ? bowling : batting;
  const selectOpeners = (mode: "current" | "chase") => {
    setSelectedOpeners(
      mode === "current"
        ? { strikerId: stats.strikerId, nonStrikerId: stats.nonStrikerId }
        : { strikerId: "", nonStrikerId: "" },
    );
    setFormError("");
    setOpenersMode(mode);
  };

  const score = (input: BallInput) => {
    store.score(input);
    if (!useMatchStore.getState().error && "vibrate" in navigator)
      navigator.vibrate(12);
    if (!useMatchStore.getState().error && store.sound) {
      try {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.connect(gain);
        gain.connect(audio.destination);
        gain.gain.value = 0.035;
        oscillator.frequency.value = input.dismissal ? 350 : 780;
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.055);
        oscillator.onended = () => {
          void audio.close();
        };
      } catch {
        /* Audio availability does not affect scoring. */
      }
    }
  };
  const openWicket = () => {
    setWicketOpen(true);
    setDismissal(isFreeHit(innings) ? "Run Out" : "Bowled");
    setFielder("");
    setDismissedEnd("striker");
    setNextBatter(nextBatters[0]?.playerId ?? "");
    setWicketRuns(0);
    setWicketExtra("none");
    setFormError("");
  };
  const saveWicket = () => {
    if (["Caught", "Run Out", "Stumped"].includes(dismissal) && !fielder) {
      setFormError("Select the fielder involved.");
      return;
    }
    if (stats.wickets < 9 && nextBatters.length && !nextBatter) {
      setFormError("Choose the incoming batter.");
      return;
    }
    score({
      runs: wicketRuns,
      dismissal,
      dismissedId:
        dismissedEnd === "nonStriker" ? stats.nonStrikerId : stats.strikerId,
      fielderId: fielder || undefined,
      incomingId:
        stats.wickets < 9 || dismissal === "Retired Hurt"
          ? nextBatter || undefined
          : undefined,
      extra: wicketExtra === "none" ? undefined : wicketExtra,
    });
    if (!useMatchStore.getState().error) setWicketOpen(false);
    else setFormError(useMatchStore.getState().error!);
  };

  return (
    <>
      <section className="match-banner">
        <div
          className="banner-photo"
          role="img"
          aria-label="A red leather cricket ball resting on green grass"
        />
        <div className="banner-content">
          <div className="banner-kicker">
            <span className="live-pill">
              <span />
              {match.status === "live"
                ? "LIVE MATCH"
                : match.status === "break"
                  ? "INNINGS BREAK"
                  : "MATCH COMPLETE"}
            </span>
            <span>{match.overs} OVERS</span>
            <span className="banner-divider" />
            {match.isDemo ? "DEMO MATCH" : "LIMITED OVERS"}
          </div>
          <div className="banner-teams">
            <div className="team-crest">
              <Shield size={25} />
              <b>{batting.shortName.slice(0, 1)}</b>
            </div>
            <h2>
              {batting.name}
              <span>vs {bowling.name}</span>
            </h2>
          </div>
          <div className="banner-score-row">
            <div className="big-score">
              {stats.runs}
              <span>/{stats.wickets}</span>
            </div>
            <div className="score-overs">
              <strong>
                {oversLabel(stats.balls)} <span>/ {match.overs}</span>
              </strong>
              <span>OVERS</span>
            </div>
            <div className="banner-rate">
              <strong>{rate(stats.runs, stats.balls)}</strong>
              <span>CURRENT RR</span>
            </div>
            {target && (
              <div className="banner-rate">
                <strong>{target}</strong>
                <span>TARGET</span>
              </div>
            )}
          </div>
          <div className="banner-bottom">
            <span>
              <span className="gold-dot" />
              {match.innings.length === 1 ? "1st" : "2nd"} innings{" "}
              <span className="banner-divider" /> {match.venue}
            </span>
            <span className="banner-date">{formatDate(match.date)}</span>
          </div>
        </div>
        <div className="banner-photo-caption">
          <span>MATCH VENUE</span>
          <strong>{match.venue}</strong>
        </div>
      </section>

      {isFreeHit(innings) && live && (
        <div className="chase-strip free-hit-strip">
          <CircleDot size={17} />
          <strong>Free hit</strong>
          <span>Next legal delivery</span>
        </div>
      )}
      {target && live && (
        <div className="chase-strip">
          <Target size={17} />
          <strong>
            {batting.name} need {Math.max(0, target - stats.runs)} runs from{" "}
            {remaining} balls
          </strong>
          <span>
            Required RR{" "}
            <b>{rate(Math.max(0, target - stats.runs), remaining)}</b>
          </span>
        </div>
      )}
      {match.status !== "live" && (
        <section className="result-strip">
          <div className="result-icon">
            {match.status === "complete" ? (
              <Trophy size={25} />
            ) : (
              <Flag size={25} />
            )}
          </div>
          <div>
            <h3>
              {match.status === "break"
                ? "That's the innings."
                : matchResult(match)}
            </h3>
            <p>
              {match.status === "break"
                ? `${bowling.name} need ${stats.runs + 1} runs from ${match.overs} overs.`
                : "The final ball is bowled. The record is yours."}
            </p>
          </div>
          <Button
            onClick={
              match.status === "break"
                ? () => {
                    selectOpeners("chase");
                  }
                : onExport
            }
          >
            {match.status === "break" ? (
              <>
                Start second innings <ArrowRight size={16} />
              </>
            ) : (
              <>
                Score sheet <ArrowDownToLine size={16} />
              </>
            )}
          </Button>
        </section>
      )}

      <div className="match-tabs">
        <div role="tablist" aria-label="Match views">
          {(
            [
              { id: "live", label: "Live scoring", icon: CircleDot },
              { id: "scorecard", label: "Scorecard", icon: Shield },
              { id: "squads", label: "Squads", icon: Users },
              { id: "insights", label: "Insights", icon: TrendingUp },
              { id: "history", label: "Over history", icon: History },
              { id: "info", label: "Match info", icon: Flag },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "active" : ""}
              onClick={() => setTab(item.id)}
            >
              <item.icon size={16} />
              {item.label}
            </button>
          ))}
        </div>
        <span className="autosave-label">
          <span />
          Autosave on
        </span>
      </div>

      {tab === "live" && (
        <div className="scoring-layout">
          <div className="scorecards-column">
            <section className="score-panel">
              <div className="panel-heading">
                <div className="panel-title">
                  <span className="heading-icon">
                    <UserRound size={17} />
                  </span>
                  <h3>At the crease</h3>
                </div>
                {live && !innings.deliveries.length ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => selectOpeners("current")}
                  >
                    <UserRound size={14} />
                    Select openers
                  </Button>
                ) : (
                  <span className="subtle-label">
                    {batting.shortName} BATTING
                  </span>
                )}
              </div>
              <div className="table-scroll">
                <table className="score-table batting-table">
                  <thead>
                    <tr>
                      <th>Batter</th>
                      <th>R</th>
                      <th>B</th>
                      <th>4s</th>
                      <th>6s</th>
                      <th>SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentBatters.map((batter) => (
                      <tr
                        key={batter.playerId}
                        className={
                          batter.playerId === stats.strikerId
                            ? "striker-row"
                            : ""
                        }
                      >
                        <td>
                          <span className="batter-avatar">
                            {playerName(match, batter.playerId)
                              .split(" ")
                              .map((word) => word[0])
                              .slice(0, 2)
                              .join("")}
                          </span>
                          <span>
                            {playerLabel(match, batter.playerId)}
                            {batter.playerId === stats.strikerId && (
                              <span className="striker-star">*</span>
                            )}
                            <small>
                              {batter.playerId === stats.strikerId
                                ? "On strike"
                                : "Non-striker"}
                            </small>
                          </span>
                        </td>
                        <td className="runs-cell">{batter.runs}</td>
                        <td>{batter.balls}</td>
                        <td>{batter.fours}</td>
                        <td>{batter.sixes}</td>
                        <td>{strikeRate(batter.runs, batter.balls)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="partnership-strip">
                <span>
                  <span className="partnership-icon">
                    <UsersIcon />
                  </span>
                  Partnership{" "}
                  <strong>
                    {stats.partnership.runs}
                    <small> ({stats.partnership.balls})</small>
                  </strong>
                </span>
                <span>
                  Last wicket{" "}
                  <strong>
                    {stats.fallOfWickets.length
                      ? `${stats.fallOfWickets.at(-1)!.score}/${stats.fallOfWickets.at(-1)!.wicket}`
                      : "-"}
                  </strong>
                </span>
              </div>
            </section>

            <section className="score-panel bowling-panel">
              <div className="panel-heading">
                <div className="panel-title">
                  <span className="heading-icon bowling-icon">
                    <CircleDot size={17} />
                  </span>
                  <h3>With the ball</h3>
                </div>
                <span className="subtle-label">
                  {bowling.shortName} BOWLING
                </span>
              </div>
              <div className="table-scroll">
                <table className="score-table">
                  <thead>
                    <tr>
                      <th>Bowler</th>
                      <th>O</th>
                      <th>M</th>
                      <th>R</th>
                      <th>W</th>
                      <th>Econ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const figures = [...stats.bowlers];
                      if (
                        !figures.some(
                          (bowler) =>
                            bowler.playerId === innings.currentBowlerId,
                        )
                      )
                        figures.push({
                          playerId: innings.currentBowlerId,
                          balls: 0,
                          maidens: 0,
                          runs: 0,
                          wickets: 0,
                          dots: 0,
                        });
                      return figures
                        .filter(
                          (bowler) =>
                            bowler.playerId === innings.currentBowlerId ||
                            bowler.playerId === previousLegal.at(-7)?.bowlerId,
                        )
                        .slice(-2)
                        .map((bowler) => (
                          <tr key={bowler.playerId}>
                            <td>
                              <span
                                className={`bowler-dot ${bowler.playerId === innings.currentBowlerId ? "current" : ""}`}
                              />
                              <span>
                                {playerLabel(match, bowler.playerId)}
                                <small>
                                  {bowler.playerId === innings.currentBowlerId
                                    ? "Current bowler"
                                    : "Previous over"}
                                </small>
                              </span>
                            </td>
                            <td>{oversLabel(bowler.balls)}</td>
                            <td>{bowler.maidens}</td>
                            <td>{bowler.runs}</td>
                            <td className="runs-cell">{bowler.wickets}</td>
                            <td>{rate(bowler.runs, bowler.balls)}</td>
                          </tr>
                        ));
                    })()}
                  </tbody>
                </table>
              </div>
              {live && (
                <div
                  className={`bowler-switch ${needsBowler ? "needs-bowler" : ""}`}
                >
                  <span>
                    <CircleDot size={14} />
                    {needsBowler
                      ? "Over complete. Select your next bowler."
                      : "Bowling this over"}
                  </span>
                  <label className="bowler-select">
                    <select
                      aria-label="Current bowler"
                      value={innings.currentBowlerId}
                      disabled={!changeAllowed}
                      onChange={(event) => store.setBowler(event.target.value)}
                    >
                      {playingXI(bowling).map((player) => (
                        <option
                          key={player.id}
                          value={player.id}
                          disabled={
                            player.id === innings.currentKeeperId ||
                            (stats.balls > 0 &&
                              stats.balls % 6 === 0 &&
                              previousLegal.at(-1)?.bowlerId === player.id)
                          }
                        >
                          {player.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} />
                  </label>
                </div>
              )}
              <div className="bowler-switch keeper-switch">
                <span>
                  <UserRound size={14} />
                  Wicketkeeper
                </span>
                <label className="bowler-select">
                  <select
                    aria-label="Current wicketkeeper"
                    value={innings.currentKeeperId ?? ""}
                    disabled={!live}
                    onChange={(event) => store.setKeeper(event.target.value)}
                  >
                    <option value="" disabled>
                      Select keeper
                    </option>
                    {playingXI(bowling).map((player) => (
                      <option
                        key={player.id}
                        value={player.id}
                        disabled={player.id === innings.currentBowlerId}
                      >
                        {player.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
              </div>
              {bowling.captainId && (
                <div className="fielding-captain">
                  Captain: {playerName(match, bowling.captainId)}
                </div>
              )}
            </section>

            <div className="insight-grid">
              <section className="score-panel over-summary">
                <div className="panel-heading">
                  <div className="panel-title">
                    <h3>This over</h3>
                  </div>
                  <span className="subtle-label">
                    {latestOver.reduce((sum, ball) => sum + ballTotal(ball), 0)}{" "}
                    RUNS
                  </span>
                </div>
                <div className="ball-sequence">
                  {latestOver.map((ball) => (
                    <span
                      key={ball.id}
                      className={`ball-chip ${ball.dismissal ? "wicket" : !ball.extra && ball.runs >= 4 ? `boundary-${ball.runs}` : ball.extra ? "extra" : ""}`}
                    >
                      {ballLabel(ball)}
                    </span>
                  ))}
                  {Array.from(
                    {
                      length: Math.max(
                        0,
                        6 - latestOver.filter(isLegal).length,
                      ),
                    },
                    (_, index) => (
                      <span
                        className="ball-chip unbowled"
                        key={`empty-${index}`}
                      >
                        ·
                      </span>
                    ),
                  )}
                </div>
                <button
                  className="text-button"
                  onClick={() => setTab("history")}
                >
                  View over history <ChevronRight size={14} />
                </button>
              </section>
              <section className="score-panel extras-summary">
                <div className="panel-heading">
                  <div className="panel-title">
                    <h3>Extras</h3>
                  </div>
                  <strong>
                    {Object.values(stats.extras).reduce(
                      (sum, value) => sum + value,
                      0,
                    )}
                  </strong>
                </div>
                <div className="extras-breakdown">
                  {[
                    ["WD", stats.extras.wide],
                    ["NB", stats.extras.noBall],
                    ["B", stats.extras.bye],
                    ["LB", stats.extras.legBye],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <strong>{value}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="score-panel worm-panel">
              <div className="panel-heading">
                <div className="panel-title">
                  <TrendingUp size={17} />
                  <h3>Runs per over</h3>
                </div>
                <span className="chart-legend">
                  <span />
                  {batting.shortName}
                </span>
              </div>
              <div className="over-chart">
                {stats.overRuns.map((runs, index) => (
                  <div className="chart-column" key={index}>
                    <span className="chart-value">{runs}</span>
                    <div
                      className={`chart-bar ${index === stats.overRuns.length - 1 ? "latest" : ""}`}
                      style={{
                        height: `${Math.max(4, (runs / Math.max(12, ...stats.overRuns)) * 70)}px`,
                      }}
                      title={`Over ${index + 1}: ${runs} runs`}
                    />
                    <span className="chart-axis">{index + 1}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside className="scoring-pad score-panel">
            <div className="panel-heading">
              <div className="panel-title">
                <h3>Scoring pad</h3>
              </div>
              <div className="button-group">
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label="Switch strike"
                  title={`Switch strike to ${playerName(match, stats.nonStrikerId)}`}
                  disabled={!live}
                  onClick={store.switchStrike}
                >
                  <ArrowRightLeft size={17} />
                </Button>
                <span className="scoring-live">
                  <span />
                  {live ? "LIVE" : "CLOSED"}
                </span>
              </div>
            </div>
            <div className="pad-batter">
              <span className="pad-strike">
                <UserRound size={15} />
                {playerName(match, stats.strikerId)} <b>*</b>
              </span>
              <span>
                Over {Math.floor(stats.balls / 6) + 1}.{(stats.balls % 6) + 1}
              </span>
            </div>
            <fieldset
              disabled={!live || needsBowler}
              className="scoring-fieldset"
            >
              <div className="pad-label">RUNS</div>
              <div className="run-buttons">
                {[0, 1, 2, 3, 4, 5, 6].map((run) => (
                  <button
                    key={run}
                    aria-label={`Score ${run} ${run === 1 ? "run" : "runs"}`}
                    className={`run-button run-${run}`}
                    onClick={() => score({ runs: run })}
                  >
                    {run}
                    {run === 4 && <small>FOUR</small>}
                    {run === 6 && <small>SIX</small>}
                  </button>
                ))}
                <button
                  className="run-button dot-ball"
                  aria-label="Score dot ball"
                  onClick={() => score({ runs: 0 })}
                >
                  <CircleDot size={22} />
                  <small>DOT</small>
                </button>
              </div>
              <div className="pad-label">EXTRAS</div>
              <div className="extra-buttons">
                <button onClick={() => score({ runs: 0, extra: "wide" })}>
                  <b>WD</b>Wide
                </button>
                <button onClick={() => score({ runs: 0, extra: "noBall" })}>
                  <b>NB</b>No ball
                </button>
                <button
                  onClick={() => {
                    setExtraOpen("bye");
                    setExtraRuns(1);
                  }}
                >
                  <b>B</b>Bye
                </button>
                <button
                  onClick={() => {
                    setExtraOpen("legBye");
                    setExtraRuns(1);
                  }}
                >
                  <b>LB</b>Leg bye
                </button>
              </div>
              <button className="wicket-button" onClick={openWicket}>
                <span>
                  <span className="wicket-stumps">III</span> Wicket
                </span>
                <ChevronRight size={17} />
              </button>
              <button
                className="text-button additional-extras"
                onClick={() => {
                  setExtraOpen("noBall");
                  setExtraRuns(0);
                }}
              >
                Additional extras <ChevronRight size={13} />
              </button>
            </fieldset>
            <div className="pad-bottom">
              <Button
                variant="outline"
                className="undo-button"
                disabled={!innings.deliveries.length && !pendingStrikeSwitch}
                onClick={store.undo}
              >
                <Undo2 size={17} />{" "}
                {pendingStrikeSwitch ? "Undo strike switch" : "Undo last ball"}
              </Button>
              <div className="pad-bottom-actions">
                <button
                  className="text-button"
                  disabled={!live}
                  onClick={() => setEndOpen(true)}
                >
                  <Flag size={14} />
                  End innings
                </button>
                <div className="more-menu-wrap">
                  <button
                    className="icon-button"
                    aria-label="More match actions"
                    onClick={() => setMenuOpen(!menuOpen)}
                  >
                    <MoreHorizontal size={19} />
                  </button>
                  {menuOpen && (
                    <div className="dropdown-menu">
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          onExport();
                        }}
                      >
                        Preview score sheet
                      </button>
                      <button
                        className="danger-text"
                        onClick={() => {
                          setMenuOpen(false);
                          setEndOpen(true);
                        }}
                      >
                        Declare / no result
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="pad-note">
              <Shield size={13} />
              <span>Every delivery. Safely saved.</span>
            </div>
          </aside>
        </div>
      )}

      {tab === "squads" && (
        <section className="score-panel squads-panel">
          <div className="panel-heading"><h3>Match squads</h3></div>
          <div className="squads-grid">
            {match.teams.map((team) => {
              const keeperId = match.innings
                .filter((item) => item.bowlingTeamId === team.id)
                .at(-1)?.currentKeeperId ?? team.keeperId;
              const substitutes = team.players.filter((player) => player.substitute);
              return (
                <section key={team.id} className="squad-column" aria-label={`${team.name} squad`}>
                  <header className="squad-heading">
                    <span className="squad-initial">{team.shortName}</span>
                    <h4>{team.name}</h4>
                  </header>
                  <h5 className="squad-group-label">Playing XI</h5>
                  <ul className="squad-list">
                    {playingXI(team).map((player) => (
                      <li key={player.id}>
                        <span className="squad-player-name">{player.name}</span>
                        <span className="squad-player-details">
                          {player.jersey && <span>#{player.jersey}</span>}
                          {team.captainId === player.id && <span title="Captain" aria-label="Captain">C</span>}
                          {keeperId === player.id && <span title="Wicketkeeper" aria-label="Wicketkeeper">WK</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {substitutes.length > 0 && (
                    <>
                      <h5 className="squad-group-label">Substitutes</h5>
                      <ul className="squad-list">
                        {substitutes.map((player) => (
                          <li key={player.id}>
                            <span className="squad-player-name">{player.name}</span>
                            {player.jersey && <span className="squad-player-details">#{player.jersey}</span>}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}

      {tab === "insights" && <MatchInsights match={match} />}

      {tab === "scorecard" && (
        <section className="score-panel full-scorecard">
          <div className="panel-heading">
            <div className="panel-title">
              <h3>Full scorecard</h3>
            </div>
            <div className="segmented">
              {match.innings.map((item, index) => (
                <button
                  key={index}
                  className={displayInningsIndex === index ? "active" : ""}
                  onClick={() => setInningsTab(index)}
                >
                  {teamById(match, item.battingTeamId).shortName}
                </button>
              ))}
            </div>
          </div>
          <div className="table-scroll">
            <table className="score-table">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>Dismissal</th>
                  <th>R</th>
                  <th>B</th>
                  <th>4s</th>
                  <th>6s</th>
                  <th>SR</th>
                </tr>
              </thead>
              <tbody>
                {displayStats.batters.map((batter) => (
                  <tr
                    key={batter.playerId}
                    className={isNotOut(batter) ? "not-out-row" : undefined}
                  >
                    <td>
                      {playerLabel(match, batter.playerId)}
                      {isNotOut(batter) && (
                        <span className="striker-star" aria-label="Not out">
                          *
                        </span>
                      )}
                    </td>
                    <td className="dismissal-cell">
                      {batter.dismissal ? (
                        <>
                          {batter.dismissal === "Bowled"
                            ? `B ${playerName(match, batter.bowlerId)}`
                            : batter.dismissal === "Caught"
                              ? `C ${playerName(match, batter.fielderId)} B ${playerName(match, batter.bowlerId)}`
                              : batter.dismissal}
                          {batter.dismissal !== "Caught" && batter.fielderId && (
                            <small>{playerName(match, batter.fielderId)}</small>
                          )}
                        </>
                      ) : batter.appeared ? (
                        <span className="not-out-badge">Not out</span>
                      ) : (
                        "Did not bat"
                      )}
                    </td>
                    <td className="runs-cell">{batter.runs}</td>
                    <td>{batter.balls}</td>
                    <td>{batter.fours}</td>
                    <td>{batter.sixes}</td>
                    <td>{strikeRate(batter.runs, batter.balls)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="full-total">
            <span>
              Extras{" "}
              <b>
                {Object.values(displayStats.extras).reduce(
                  (sum, value) => sum + value,
                  0,
                )}
              </b>
              <small>
                {" "}
                (wd {displayStats.extras.wide}, nb {displayStats.extras.noBall},
                b {displayStats.extras.bye}, lb {displayStats.extras.legBye})
              </small>
            </span>
            <strong>
              Total {displayStats.runs}/{displayStats.wickets}{" "}
              <small>({oversLabel(displayStats.balls)} ov)</small>
            </strong>
          </div>
          <div className="panel-heading">
            <h3>Bowling analysis</h3>
          </div>
          <div className="table-scroll">
            <table className="score-table">
              <thead>
                <tr>
                  <th>Bowler</th>
                  <th>O</th>
                  <th>M</th>
                  <th>R</th>
                  <th>W</th>
                  <th>Econ</th>
                </tr>
              </thead>
              <tbody>
                {displayStats.bowlers.map((bowler) => (
                  <tr key={bowler.playerId}>
                    <td>{playerLabel(match, bowler.playerId)}</td>
                    <td>{oversLabel(bowler.balls)}</td>
                    <td>{bowler.maidens}</td>
                    <td>{bowler.runs}</td>
                    <td>{bowler.wickets}</td>
                    <td>{rate(bowler.runs, bowler.balls)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="fall-of-wickets">
            <h4>Fall of wickets</h4>
            {displayStats.fallOfWickets.length ? (
              displayStats.fallOfWickets.map((wicket) => (
                <span key={wicket.wicket}>
                  {wicket.wicket}-{wicket.score}{" "}
                  <small>
                    ({playerName(match, wicket.playerId)},{" "}
                    {oversLabel(wicket.balls)})
                  </small>
                </span>
              ))
            ) : (
              <p>No wickets have fallen.</p>
            )}
          </div>
        </section>
      )}

      {tab === "history" && (
        <section className="score-panel history-panel">
          <div className="panel-heading">
            <div className="panel-title">
              <History size={18} />
              <h3>Over by over</h3>
            </div>
            <span className="subtle-label">
              {innings.deliveries.length} DELIVERIES
            </span>
          </div>
          {overs
            .slice()
            .reverse()
            .map((over, reverseIndex) => (
              <div className="over-history-row" key={reverseIndex}>
                <div className="over-number">
                  <strong>{overs.length - reverseIndex}</strong>
                  <span>OVER</span>
                </div>
                <div className="over-history-detail">
                  <span>
                    {over[0]
                      ? playerName(match, over[0].bowlerId)
                      : "Awaiting first delivery"}
                  </span>
                  <div className="ball-sequence">
                    {over.map((ball) => (
                      <span
                        className={`ball-chip ${ball.dismissal ? "wicket" : ball.runs >= 4 ? `boundary-${ball.runs}` : ""}`}
                        key={ball.id}
                        title={`${playerName(match, ball.strikerId)}: ${ballLabel(ball)}`}
                      >
                        {ballLabel(ball)}
                      </span>
                    ))}
                  </div>
                </div>
                <strong>
                  {over.reduce((sum, ball) => sum + ballTotal(ball), 0)}{" "}
                  <small>runs</small>
                </strong>
              </div>
            ))}
        </section>
      )}

      {tab === "info" && (
        <section className="score-panel match-info">
          <div className="panel-heading">
            <h3>Match information</h3>
            <Flag size={18} />
          </div>
          <dl>
            {[
              ["Competition", match.name],
              ["Date", formatDate(match.date)],
              ["Venue", match.venue],
              ["Format", `${match.overs}-over limited overs`],
              ["Teams", `${match.teams[0].name} v ${match.teams[1].name}`],
              [
                "Toss",
                `${teamById(match, match.tossWinnerId).name} won and chose to ${match.tossDecision}`,
              ],
              [
                "Status",
                match.status === "complete"
                  ? matchResult(match)
                  : match.status === "break"
                    ? "Innings break"
                    : "Live",
              ],
              ["Match ID", match.id],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <Dialog
        open={openersMode !== null}
        onOpenChange={(open) => {
          if (!open) setOpenersMode(null);
        }}
        title={
          openersMode === "chase"
            ? "Start the second innings"
            : "Select opening batters"
        }
        description={`Choose who faces the first ball for ${openingTeam.name}.`}
      >
        <OpeningBattersFields
          teamName={openingTeam.name}
          players={openingTeam.players}
          value={selectedOpeners}
          onChange={setSelectedOpeners}
        />
        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setOpenersMode(null)}>
            Cancel
          </Button>
          <Button
            disabled={
              !selectedOpeners.strikerId ||
              !selectedOpeners.nonStrikerId ||
              selectedOpeners.strikerId === selectedOpeners.nonStrikerId
            }
            onClick={() => {
              if (openersMode === "chase") store.startChase(selectedOpeners);
              else store.setOpeners(selectedOpeners);
              const error = useMatchStore.getState().error;
              if (error) {
                setFormError(error);
                return;
              }
              if (openersMode === "chase") setInningsTab(1);
              setOpenersMode(null);
            }}
          >
            {openersMode === "chase" ? "Start innings" : "Save openers"}
            <ArrowRight size={16} />
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={wicketOpen}
        onOpenChange={setWicketOpen}
        title="Record a dismissal"
        description={`On strike: ${playerName(match, stats.strikerId)}`}
      >
        <div className="dismissal-options">
          {(
            [
              "Bowled",
              "Caught",
              "LBW",
              "Run Out",
              "Stumped",
              "Hit Wicket",
              "Retired Hurt",
            ] as Dismissal[]
          ).map((type) => (
            <button
              key={type}
              disabled={
                isFreeHit(innings) &&
                !["Run Out", "Retired Hurt"].includes(type)
              }
              className={dismissal === type ? "selected" : ""}
              onClick={() => {
                setDismissal(type);
                if (type === "Stumped")
                  setFielder(innings.currentKeeperId ?? "");
                setFormError("");
              }}
            >
              {type}
            </button>
          ))}
        </div>
        <div className="dialog-fields">
          {["Caught", "Run Out", "Stumped"].includes(dismissal) && (
            <label>
              Fielder
              <select
                value={fielder}
                onChange={(event) => setFielder(event.target.value)}
              >
                <option value="">Select fielder</option>
                {bowling.players.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                    {player.substitute ? " (sub)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {["Run Out", "Retired Hurt"].includes(dismissal) && (
            <label>
              Batter out
              <select
                value={dismissedEnd}
                onChange={(event) => setDismissedEnd(event.target.value)}
              >
                <option value="striker">
                  {playerName(match, stats.strikerId)} (striker)
                </option>
                <option value="nonStriker">
                  {playerName(match, stats.nonStrikerId)} (non-striker)
                </option>
              </select>
            </label>
          )}
          {dismissal === "Run Out" && (
            <>
              <label>
                Completed runs
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={wicketRuns}
                  onChange={(event) =>
                    setWicketRuns(Number(event.target.value))
                  }
                />
              </label>
              <label>
                Delivery type
                <select
                  value={wicketExtra}
                  onChange={(event) =>
                    setWicketExtra(event.target.value as typeof wicketExtra)
                  }
                >
                  <option value="none">Legal delivery</option>
                  <option value="wide">Wide</option>
                  <option value="noBall">No ball</option>
                </select>
              </label>
            </>
          )}
          {(stats.wickets < 9 || dismissal === "Retired Hurt") && (
            <label>
              Incoming batter
              <select
                value={nextBatter}
                onChange={(event) => setNextBatter(event.target.value)}
              >
                <option value="">Select batter</option>
                {nextBatters.map((batter) => (
                  <option key={batter.playerId} value={batter.playerId}>
                    {playerName(match, batter.playerId)}
                    {batter.dismissal === "Retired Hurt" ? " (returning)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setWicketOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={saveWicket}>
            Record {dismissal === "Retired Hurt" ? "retirement" : "wicket"}{" "}
            <ArrowRight size={16} />
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={extraOpen !== null}
        onOpenChange={(open) => {
          if (!open) setExtraOpen(null);
        }}
        title="Record extras"
        description="Choose the delivery type and runs."
      >
        <div className="dialog-fields">
          <label>
            Extra type
            <select
              value={extraOpen ?? "bye"}
              onChange={(event) => {
                setExtraOpen(event.target.value as Extra);
                setExtraRuns(
                  event.target.value === "bye" ||
                    event.target.value === "legBye"
                    ? 1
                    : 0,
                );
              }}
            >
              <option value="wide">Wide</option>
              <option value="noBall">No ball</option>
              <option value="bye">Bye</option>
              <option value="legBye">Leg bye</option>
            </select>
          </label>
          {extraOpen === "noBall" && (
            <label>
              Runs credited to
              <select
                value={noBallCredit}
                onChange={(event) =>
                  setNoBallCredit(event.target.value as typeof noBallCredit)
                }
              >
                <option value="bat">Batter</option>
                <option value="bye">Byes</option>
                <option value="legBye">Leg byes</option>
              </select>
            </label>
          )}
          <label>
            {extraOpen === "wide"
              ? "Additional wides (plus 1 penalty)"
              : extraOpen === "noBall"
                ? "Additional runs (plus 1 penalty)"
                : "Runs completed"}
            <div className="numeric-options">
              {[0, 1, 2, 3, 4, 5, 6].map((value) => (
                <button
                  key={value}
                  disabled={
                    value === 0 &&
                    (extraOpen === "bye" || extraOpen === "legBye")
                  }
                  className={extraRuns === value ? "selected" : ""}
                  onClick={() => setExtraRuns(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </label>
        </div>
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setExtraOpen(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              score({
                runs: extraRuns,
                extra: extraOpen!,
                noBallExtra:
                  extraOpen === "noBall" && noBallCredit !== "bat"
                    ? noBallCredit
                    : undefined,
              });
              if (!useMatchStore.getState().error) setExtraOpen(null);
            }}
          >
            Record extra <ArrowRight size={16} />
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={endOpen}
        onOpenChange={setEndOpen}
        title="Close this innings?"
        description={`${batting.name} are ${stats.runs}/${stats.wickets} after ${oversLabel(stats.balls)} overs.`}
      >
        <div className="end-innings-options">
          <Button
            onClick={() => {
              store.endInnings();
              setEndOpen(false);
            }}
          >
            <Flag size={16} /> Declare innings
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              store.abandon();
              setEndOpen(false);
            }}
          >
            <X size={16} /> Abandon match · No result
          </Button>
          <Button variant="ghost" onClick={() => setEndOpen(false)}>
            Keep scoring
          </Button>
        </div>
      </Dialog>
    </>
  );
}

function UsersIcon() {
  return <UserRound size={13} />;
}
