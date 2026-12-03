"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudOff,
  FileText,
  LayoutGrid,
  Loader2,
  MapPin,
  Menu,
  Moon,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  Trophy,
  Upload,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { initializeStore, useMatchStore } from "@/lib/store";
import {
  matchResult,
  oversLabel,
  playerName,
  playingXI,
  statsFor,
} from "@/lib/scoring";
import { downloadBlob, formatDate } from "@/lib/utils";
import { MatchSetup } from "./match-setup";
import { LiveScoring } from "./live-scoring";
import { ScoreSheet } from "./score-sheet";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { CloudArchive } from "./cloud-archive";

type View =
  "live" | "matches" | "teams" | "statistics" | "sheets" | "setup" | "preview";
const navigation = [
  { id: "live", label: "Match centre", icon: LayoutGrid },
  { id: "matches", label: "My matches", icon: Trophy },
  { id: "teams", label: "Teams & players", icon: Users },
  { id: "statistics", label: "Statistics", icon: Activity },
  { id: "sheets", label: "Score sheets", icon: FileText },
] as const;

export function Workspace() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("live");
  const [online, setOnline] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void> }) | null
  >(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const state = useMatchStore();
  const match = state.matches.find((item) => item.id === state.activeId);

  useEffect(() => {
    void initializeStore()
      .then(() => setReady(true))
      .catch(() => {
        setToast(
          "Could not recover local matches. You can import a backup in Settings.",
        );
        setReady(true);
      });
    setOnline(navigator.onLine);
    const update = () => setOnline(navigator.onLine);
    const install = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("beforeinstallprompt", install);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker
        .register("/sw.js")
        .then(async () => {
          const registration = await navigator.serviceWorker.ready;
          const urls = performance
            .getEntriesByType("resource")
            .map((entry) => entry.name)
            .filter(
              (url) =>
                url.startsWith(location.origin) &&
                url.includes("/_next/static/"),
            );
          registration.active?.postMessage({ type: "CACHE_ASSETS", urls });
        })
        .catch(() =>
          setToast(
            "Offline app installation is unavailable in this browser. Match data is still saved locally.",
          ),
        );
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("beforeinstallprompt", install);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = state.dark ? "dark" : "light";
  }, [state.dark]);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timeout);
  }, [toast]);
  const navigate = (next: View) => {
    setView(next);
    setMobileNav(false);
    setQuery("");
  };
  const exportBackup = () => {
    if (match) {
      downloadBlob(
        new Blob([JSON.stringify(match, null, 2)], {
          type: "application/json",
        }),
        `${match.name.replace(/[^a-z0-9]/gi, "-")}-backup.json`,
      );
      setToast("Match backup downloaded.");
    }
  };
  const openMatch = (id: string, destination: View = "live") => {
    state.selectMatch(id);
    navigate(destination);
  };
  const title =
    view === "preview"
      ? "Score sheet preview"
      : view === "setup"
        ? "New match"
        : (navigation.find((item) => item.id === view)?.label ??
          "Match centre");

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <a href="/" className="brand" aria-label="CricketScore Pro home">
          <span className="brand-symbol">
            <Trophy size={23} strokeWidth={1.7} />
          </span>
          <span>
            CricketScore<span className="brand-pro">PRO</span>
          </span>
        </a>
        <button
          className="workspace-switch"
          onClick={() => {
            navigate("matches");
          }}
        >
          <span className="workspace-avatar">C</span>
          <span>
            <strong>Club workspace</strong>
            <small>Local cricket, elevated.</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <span className="nav-caption">WORKSPACE</span>
        <nav aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={
                view === item.id ||
                (item.id === "live" && ["setup", "preview"].includes(view))
                  ? "nav-item active"
                  : "nav-item"
              }
              onClick={() => navigate(item.id)}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {item.id === "live" && match?.status === "live" && (
                <span className="nav-live-dot" />
              )}
              {item.id === "matches" && (
                <span className="nav-count">{state.matches.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-workspace">
            <span className="local-icon">
              <ShieldCheck size={23} />
            </span>
            <strong>Your match. Your record.</strong>
            <p>
              {state.matches.length} match
              {state.matches.length !== 1 ? "es" : ""} saved on this device
            </p>
            <div>
              <span />
              {online ? "Ready for match day" : "Scoring offline"}
            </div>
            {installPrompt && (
              <button
                className="install-button"
                onClick={() => {
                  void installPrompt.prompt();
                  setInstallPrompt(null);
                }}
              >
                <ArrowDownToLine size={13} /> Install app
              </button>
            )}
          </div>
          <button className="nav-item" onClick={() => setSettings(true)}>
            <Settings2 size={18} />
            <span>Settings</span>
          </button>
          <button className="nav-item" onClick={() => setHelp(true)}>
            <CircleHelp size={18} />
            <span>Help & resources</span>
            <ArrowRight size={14} />
          </button>
          <div className="sidebar-user">
            <span className="user-avatar">SC</span>
            <span>
              <strong>Club scorer</strong>
              <small>Match day workspace</small>
            </span>
            <button
              className="theme-toggle"
              aria-label={
                state.dark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={state.dark ? "Light mode" : "Dark mode"}
              onClick={state.toggleDark}
            >
              {state.dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>
      </aside>
      {mobileNav && (
        <button
          className="nav-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNav(false)}
        />
      )}

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb-home">Workspace</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <span className={`connection-badge ${!online ? "offline" : ""}`}>
              {online ? <Wifi size={13} /> : <CloudOff size={13} />}
              {online ? "Local-first scoring" : "Offline mode"}
            </span>
            <span className="topbar-divider" />
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => setNotice(true)}
            >
              <Bell size={18} />
              <span />
            </button>
            <button
              className="icon-button header-help"
              aria-label="Help"
              onClick={() => setHelp(true)}
            >
              <CircleHelp size={18} />
            </button>
            <span className="user-avatar top-avatar">SC</span>
          </div>
        </header>

        <main className="main-content">
          {!ready ? (
            <div className="app-loading">
              <Trophy size={34} />
              <Loader2 size={22} className="spin" />
              <p>Opening your scorebook…</p>
            </div>
          ) : (
            <>
              {view !== "setup" && (
                <div className="page-heading">
                  <div>
                    <div className="section-eyebrow">
                      {view === "live"
                        ? "THE GAME, AS IT HAPPENS"
                        : "YOUR CLUB. YOUR CRICKET."}
                    </div>
                    <h1>{title}</h1>
                    <p className="page-subtitle">
                      {view === "live"
                        ? (match?.name ?? "Ready for the first ball.")
                        : view === "matches"
                          ? "Every innings has a story. Keep yours here."
                          : view === "teams"
                            ? "The players behind the game."
                            : view === "statistics"
                              ? "The numbers that tell the story."
                              : view === "sheets"
                                ? "Match-day records, made to last."
                                : match?.name}
                      <span className="subtitle-dot">·</span>
                      {view === "live" ? "2026/27 season" : "Club workspace"}
                    </p>
                  </div>
                  <div className="page-heading-actions">
                    {view === "live" && (
                      <Button
                        variant="outline"
                        onClick={() => setSettings(true)}
                      >
                        <Settings2 size={15} />
                        <span>Match settings</span>
                      </Button>
                    )}
                    {view === "preview" ? (
                      <Button
                        variant="outline"
                        onClick={() => navigate("live")}
                      >
                        <ArrowLeft size={16} /> Back to match
                      </Button>
                    ) : (
                      <Button onClick={() => navigate("setup")}>
                        <Plus size={17} /> New match
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {state.error && (
                <div className="error-banner" role="alert">
                  <span>{state.error}</span>
                  <button
                    className="icon-button"
                    aria-label="Dismiss error"
                    onClick={state.clearError}
                  >
                    <X size={17} />
                  </button>
                </div>
              )}
              {!online && (
                <div className="offline-banner">
                  <CloudOff size={16} /> You&apos;re offline. Scoring and
                  autosave remain available on this device.
                </div>
              )}
              {view === "setup" && (
                <MatchSetup onClose={() => navigate("live")} />
              )}
              {view === "live" && match && (
                <LiveScoring
                  key={match.id}
                  match={match}
                  onExport={() => navigate("preview")}
                />
              )}
              {view === "preview" && match && <ScoreSheet match={match} />}
              {(view === "matches" || view === "sheets") && (
                <>
                  <div className="list-toolbar">
                    <div className="search-input">
                      <Search size={16} />
                      <input
                        placeholder="Search your matches…"
                        aria-label="Search matches"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                      />
                    </div>
                    <span>
                      {state.matches.length} match
                      {state.matches.length !== 1 ? "es" : ""}
                    </span>
                  </div>
                  <div className="match-list">
                    {state.matches
                      .filter((item) =>
                        `${item.name} ${item.venue} ${item.teams.map((team) => team.name).join(" ")}`
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                      )
                      .map((item) => {
                        const stats = statsFor(item);
                        return (
                          <article className="match-list-item" key={item.id}>
                            <div className="match-list-icon">
                              {view === "sheets" ? (
                                <FileText size={23} />
                              ) : (
                                <Trophy size={23} />
                              )}
                            </div>
                            <div className="match-list-main">
                              <div className="match-list-kicker">
                                {item.name}
                                <span className={`status-tag ${item.status}`}>
                                  {item.status === "live"
                                    ? "Live"
                                    : item.status === "break"
                                      ? "Innings break"
                                      : "Completed"}
                                </span>
                                {item.isDemo && (
                                  <span className="demo-tag">DEMO</span>
                                )}
                              </div>
                              <h3>
                                {item.teams[0].name} <span>vs</span>{" "}
                                {item.teams[1].name}
                              </h3>
                              <p>
                                <MapPin size={13} />
                                {item.venue}
                                <span>·</span>
                                {formatDate(item.date)}
                              </p>
                              {item.status === "complete" && (
                                <strong className="match-list-result">
                                  {matchResult(item)}
                                </strong>
                              )}
                            </div>
                            <div className="match-list-score">
                              <strong>
                                {stats.runs}/{stats.wickets}
                              </strong>
                              <span>
                                {oversLabel(stats.balls)} / {item.overs} overs
                              </span>
                            </div>
                            <Button
                              variant={
                                view === "sheets" ? "default" : "outline"
                              }
                              onClick={() =>
                                openMatch(
                                  item.id,
                                  view === "sheets" ? "preview" : "live",
                                )
                              }
                            >
                              {view === "sheets" ? (
                                <>
                                  <FileText size={15} /> Score sheet
                                </>
                              ) : (
                                <>
                                  Open match <ArrowRight size={15} />
                                </>
                              )}
                            </Button>
                          </article>
                        );
                      })}
                    {!state.matches.some((item) =>
                      `${item.name} ${item.venue} ${item.teams.map((team) => team.name).join(" ")}`
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    ) && (
                      <div className="empty-state">
                        <Search size={30} />
                        <h3>No matching matches</h3>
                        <p>Try a team name, competition, or venue.</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {view === "teams" && match && (
                <>
                  <div className="context-selector">
                    <label>
                      Match
                      <select
                        value={match.id}
                        onChange={(event) =>
                          state.selectMatch(event.target.value)
                        }
                      >
                        {state.matches.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="team-rosters">
                    {match.teams.map((team, teamIndex) => (
                      <section key={team.id} className="score-panel">
                        <div className="team-roster-heading">
                          <span
                            className={`team-roster-crest team-${teamIndex}`}
                          >
                            <ShieldCheck size={27} />
                          </span>
                          <div>
                            <h2>{team.name}</h2>
                            <p>
                              {playingXI(team).length} playing XI ·{" "}
                              {
                                team.players.filter(
                                  (player) => player.substitute,
                                ).length
                              }{" "}
                              substitutes
                            </p>
                          </div>
                        </div>
                        {team.players.map((player, index) => (
                          <div className="roster-player" key={player.id}>
                            <span>
                              {player.jersey ||
                                String(index + 1).padStart(2, "0")}
                            </span>
                            <strong>{player.name}</strong>
                            <small>
                              {player.substitute
                                ? "Substitute"
                                : [
                                    team.captainId === player.id
                                      ? "Captain"
                                      : "",
                                    (match.innings
                                      .filter(
                                        (innings) =>
                                          innings.bowlingTeamId === team.id,
                                      )
                                      .at(-1)?.currentKeeperId ??
                                      team.keeperId) === player.id
                                      ? "Keeper"
                                      : "",
                                    match.innings.some(
                                      (innings) =>
                                        innings.battingTeamId === team.id &&
                                        [
                                          innings.openingStrikerId,
                                          innings.openingNonStrikerId,
                                        ].includes(player.id),
                                    )
                                      ? "Opening batter"
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ") || "Playing XI"}
                            </small>
                          </div>
                        ))}
                      </section>
                    ))}
                  </div>
                </>
              )}

              {view === "statistics" && <Statistics />}
              <footer className="workspace-footer">
                <span>
                  <span />
                  {state.savedAt
                    ? `Saved on this device · ${new Date(state.savedAt).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" })}`
                    : "Your workspace is ready"}
                </span>
                <span>
                  For the love of the game.
                  <span className="footer-mark">
                    <Trophy size={12} />
                  </span>
                </span>
              </footer>
            </>
          )}
        </main>
      </div>
      <CloudArchive match={match} />

      <input
        type="file"
        accept="application/json,.json"
        className="sr-only"
        ref={fileInput}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            if (file.size > 5_000_000)
              throw new Error("Backup exceeds the 5 MB limit.");
            state.importMatch(JSON.parse(await file.text()));
            setSettings(false);
            navigate("live");
            setToast("Match restored successfully.");
          } catch (error) {
            setToast(
              error instanceof Error
                ? error.message
                : "Unable to restore this file.",
            );
          } finally {
            event.target.value = "";
          }
        }}
      />
      <Dialog
        open={settings}
        onOpenChange={setSettings}
        title="Workspace settings"
        description="Your preferences and match backups."
      >
        <div className="settings-rows">
          <div>
            <span>
              <strong>Dark appearance</strong>
              <small>Switch the colour of your workspace</small>
            </span>
            <button
              className={`toggle ${state.dark ? "on" : ""}`}
              role="switch"
              aria-checked={state.dark}
              aria-label="Dark appearance"
              onClick={state.toggleDark}
            >
              <span />
            </button>
          </div>
          <div>
            <span>
              <strong>Delivery sound</strong>
              <small>A subtle confirmation for each ball</small>
            </span>
            <button
              className={`toggle ${state.sound ? "on" : ""}`}
              role="switch"
              aria-checked={state.sound}
              aria-label="Delivery sound"
              onClick={state.toggleSound}
            >
              <span />
            </button>
          </div>
          <div>
            <span>
              <strong>Match backup</strong>
              <small>{match?.name ?? "No active match"}</small>
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!match}
              onClick={exportBackup}
            >
              <ArrowDownToLine size={14} /> Export JSON
            </Button>
          </div>
          <div>
            <span>
              <strong>Restore a match</strong>
              <small>Import a CricketScore Pro backup</small>
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={14} /> Import
            </Button>
          </div>
        </div>
        <p className="settings-note">
          <ShieldCheck size={16} />
          Matches are saved locally after each delivery. Export backups before
          clearing browser data or switching devices.
        </p>
      </Dialog>
      <Dialog
        open={help}
        onOpenChange={setHelp}
        title="Scorer's desk"
        description="A few match-day essentials."
      >
        <div className="help-content">
          <h3>Recording a delivery</h3>
          <p>
            Tap a run value for an immediate update. Wide and no ball record the
            one-run penalty; use Additional extras for extra runs. Byes and leg
            byes let you choose the number of runs.
          </p>
          <h3>Wickets & strike</h3>
          <p>
            Choose Wicket, the dismissal, any fielder involved, and the incoming
            batter. Strike rotates automatically. Choose a new bowler after each
            over.
          </p>
          <h3>Correcting & recovering</h3>
          <p>
            Undo reverses the entire last delivery. Matches restore
            automatically on this device. Export a JSON backup from Settings for
            another device.
          </p>
          <h3>Official records</h3>
          <p>
            Open Score sheets to preview and download an A4 match record. This
            application uses standard limited-overs rules; DLS, penalties, and
            competition-specific rules are not supported.
          </p>
        </div>
      </Dialog>
      <Dialog
        open={notice}
        onOpenChange={setNotice}
        title="Workspace activity"
        description="Your match-day activity."
      >
        <div className="notification-content">
          <span className="notification-check">
            <Check size={22} />
          </span>
          <div>
            <strong>Local autosave is active</strong>
            <p>
              {state.savedAt
                ? `Last saved ${new Date(state.savedAt).toLocaleString("en-AU")}.`
                : "Your next delivery will be saved automatically."}
            </p>
            <small>
              {state.matches.length} match
              {state.matches.length !== 1 ? "es" : ""} available on this device.
            </small>
          </div>
        </div>
      </Dialog>
      {toast && (
        <div className="toast" role="status">
          <ShieldCheck size={18} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function Statistics() {
  const matches = useMatchStore((state) => state.matches);
  const allStats = matches.flatMap((match) =>
    match.innings.map((_, index) => ({ match, stats: statsFor(match, index) })),
  );
  const runs = allStats.reduce((sum, entry) => sum + entry.stats.runs, 0);
  const wickets = allStats.reduce((sum, entry) => sum + entry.stats.wickets, 0);
  const boundaries = allStats
    .flatMap((entry) => entry.stats.batters)
    .reduce((sum, batter) => sum + batter.fours + batter.sixes, 0);
  const batters = allStats
    .flatMap((entry) =>
      entry.stats.batters
        .filter((batter) => batter.appeared)
        .map((batter) => ({ ...batter, match: entry.match })),
    )
    .sort((first, second) => second.runs - first.runs)
    .slice(0, 8);
  const bowlers = allStats
    .flatMap((entry) =>
      entry.stats.bowlers.map((bowler) => ({ ...bowler, match: entry.match })),
    )
    .sort(
      (first, second) =>
        second.wickets - first.wickets || first.runs - second.runs,
    )
    .slice(0, 8);
  return (
    <>
      <div className="statistics-kpis">
        {[
          ["Matches recorded", matches.length, Trophy],
          ["Total runs", runs, Activity],
          ["Wickets taken", wickets, CircleHelp],
          ["Boundaries", boundaries, FlagIcon],
        ].map(([label, value, Icon]) => {
          const KpiIcon = Icon as typeof Trophy;
          return (
            <div className="stat-kpi" key={String(label)}>
              <KpiIcon size={20} />
              <span>{String(label)}</span>
              <strong>{String(value)}</strong>
            </div>
          );
        })}
      </div>
      <div className="team-rosters">
        <section className="score-panel">
          <div className="panel-heading">
            <h3>Leading innings</h3>
            <Trophy size={18} />
          </div>
          {batters.map((batter, index) => (
            <div
              className="leader-row"
              key={`${batter.match.id}-${batter.playerId}-${index}`}
            >
              <span className="leader-rank">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <strong>{playerName(batter.match, batter.playerId)}</strong>
                <small>{batter.match.name}</small>
              </div>
              <b>
                {batter.runs}
                <small>runs</small>
              </b>
            </div>
          ))}
        </section>
        <section className="score-panel">
          <div className="panel-heading">
            <h3>Best bowling figures</h3>
            <Activity size={18} />
          </div>
          {bowlers.map((bowler, index) => (
            <div
              className="leader-row"
              key={`${bowler.match.id}-${bowler.playerId}-${index}`}
            >
              <span className="leader-rank">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <strong>{playerName(bowler.match, bowler.playerId)}</strong>
                <small>{bowler.match.name}</small>
              </div>
              <b>
                {bowler.wickets}/{bowler.runs}
                <small>{oversLabel(bowler.balls)} ov</small>
              </b>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
function FlagIcon(props: { size?: number }) {
  return <BookOpen {...props} />;
}
