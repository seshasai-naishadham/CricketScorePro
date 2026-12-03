"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash2,
  Trophy,
  Users,
  Flag,
} from "lucide-react";
import { setupSchema, matchSchema, type SetupValues } from "@/lib/schemas";
import { createInnings } from "@/lib/scoring";
import { useMatchStore } from "@/lib/store";
import type { Match, OpeningBatters, Player, Team } from "@/lib/types";
import { Button } from "./ui/button";
import { OpeningBattersFields } from "./opening-batters";

export function MatchSetup({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<SetupValues | null>(null);
  const [squads, setSquads] = useState<[Player[], Player[]]>([[], []]);
  const [teamTab, setTeamTab] = useState(0);
  const [tossWinner, setTossWinner] = useState(0);
  const [decision, setDecision] = useState<"bat" | "bowl">("bat");
  const [roles, setRoles] = useState<
    [
      { captainId: string; keeperId: string },
      { captainId: string; keeperId: string },
    ]
  >([
    { captainId: "", keeperId: "" },
    { captainId: "", keeperId: "" },
  ]);
  const [openingPairs, setOpeningPairs] = useState<
    [OpeningBatters, OpeningBatters]
  >([
    { strikerId: "", nonStrikerId: "" },
    { strikerId: "", nonStrikerId: "" },
  ]);
  const battingIndex = decision === "bat" ? tossWinner : 1 - tossWinner;
  const [error, setError] = useState("");
  const addMatch = useMatchStore((state) => state.addMatch);
  const form = useForm<SetupValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      name: "",
      date: new Date().toLocaleDateString("en-CA"),
      venue: "",
      overs: 20,
      teamA: "",
      teamB: "",
    },
  });

  const detailsSubmit = (data: SetupValues) => {
    setValues(data);
    if (!squads[0].length)
      setSquads(
        [0, 1].map((team) =>
          Array.from({ length: 11 }, (_, index) => ({
            id: crypto.randomUUID(),
            name: "",
            jersey: String(index + 1),
            substitute: false,
          })),
        ) as [Player[], Player[]],
      );
    setStep(1);
  };
  const updatePlayer = (
    index: number,
    field: "name" | "jersey",
    value: string,
  ) =>
    setSquads(
      (current) =>
        current.map((squad, team) =>
          team === teamTab
            ? squad.map((player, position) =>
                position === index ? { ...player, [field]: value } : player,
              )
            : squad,
        ) as [Player[], Player[]],
    );
  const validateSquads = () => {
    if (squads.some((squad) => squad.some((player) => !player.name.trim()))) {
      setError("Enter a name for every player, including substitutes.");
      return;
    }
    if (
      squads.some(
        (squad) =>
          new Set(squad.map((player) => player.name.trim().toLowerCase()))
            .size !== squad.length,
      )
    ) {
      setError("Each player within a team must have a unique name.");
      return;
    }
    if (roles.some((role) => !role.captainId || !role.keeperId)) {
      setError("Select a captain and wicketkeeper for both teams.");
      return;
    }
    setError("");
    setStep(2);
  };
  const start = () => {
    if (!values) return;
    const openers = openingPairs[battingIndex];
    if (
      !openers.strikerId ||
      !openers.nonStrikerId ||
      openers.strikerId === openers.nonStrikerId
    ) {
      setError("Select two different opening batters.");
      return;
    }
    const teams = [values.teamA, values.teamB].map((name, index) => ({
      id: crypto.randomUUID(),
      name,
      shortName: name
        .split(/\s+/)
        .map((word) => word[0])
        .join("")
        .slice(0, 4)
        .toUpperCase(),
      players: squads[index].map((player) => ({
        ...player,
        name: player.name.trim(),
      })),
      captainId: roles[index].captainId,
      keeperId: roles[index].keeperId,
    })) as [Team, Team];
    const now = new Date().toISOString();
    const match: Match = {
      id: crypto.randomUUID(),
      name: values.name,
      date: values.date,
      venue: values.venue,
      overs: values.overs,
      teams,
      tossWinnerId: teams[tossWinner].id,
      tossDecision: decision,
      innings: [
        createInnings(teams[battingIndex], teams[1 - battingIndex], openers),
      ],
      status: "live",
      createdAt: now,
      updatedAt: now,
    };
    const parsed = matchSchema.safeParse(match);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your match details.");
      return;
    }
    addMatch(match);
    onClose();
  };

  return (
    <div className="setup-page">
      <button className="text-button back-link" onClick={onClose}>
        <ArrowLeft size={16} /> Back to workspace
      </button>
      <div className="section-eyebrow">A NEW CHAPTER</div>
      <h1>Create a match</h1>
      <p className="page-subtitle">Set the stage. We&apos;ll keep the score.</p>
      <div className="setup-steps">
        {["Match details", "Playing XI", "The toss"].map((label, index) => (
          <div
            key={label}
            className={index === step ? "current" : index < step ? "done" : ""}
          >
            <span>{index < step ? <Check size={16} /> : index + 1}</span>
            {label}
          </div>
        ))}
      </div>
      <section className="setup-form">
        {step === 0 && (
          <form onSubmit={form.handleSubmit(detailsSubmit)}>
            <div className="panel-title">
              <Trophy size={20} />
              <h2>Match details</h2>
            </div>
            <div className="form-grid">
              {(
                [
                  ["name", "Match name", "e.g. Saturday Premier League"],
                  ["date", "Match date", ""],
                  ["venue", "Venue", "e.g. Melbourne Cricket Ground"],
                  ["overs", "Overs per innings", "20"],
                  ["teamA", "Team A", "Home team"],
                  ["teamB", "Team B", "Away team"],
                ] as const
              ).map(([field, label, placeholder]) => (
                <label key={field}>
                  {label}
                  <input
                    aria-label={label}
                    aria-invalid={Boolean(form.formState.errors[field])}
                    aria-describedby={
                      form.formState.errors[field]
                        ? `${field}-error`
                        : undefined
                    }
                    type={
                      field === "date"
                        ? "date"
                        : field === "overs"
                          ? "number"
                          : "text"
                    }
                    min={field === "overs" ? 1 : undefined}
                    max={field === "overs" ? 200 : undefined}
                    placeholder={placeholder}
                    {...form.register(
                      field,
                      field === "overs" ? { valueAsNumber: true } : {},
                    )}
                  />
                  {form.formState.errors[field] && (
                    <span className="field-error" id={`${field}-error`}>
                      {form.formState.errors[field]?.message}
                    </span>
                  )}
                </label>
              ))}
            </div>
            <div className="overs-presets">
              {[5, 10, 15, 20, 30, 40, 50].map((overs) => (
                <button
                  key={overs}
                  type="button"
                  className={form.watch("overs") === overs ? "selected" : ""}
                  onClick={() => form.setValue("overs", overs)}
                >
                  {overs}
                </button>
              ))}
            </div>
            <div className="form-footer">
              <span>Limited-overs cricket</span>
              <Button type="submit">
                Set up teams <ArrowRight size={16} />
              </Button>
            </div>
          </form>
        )}
        {step === 1 && (
          <>
            <div className="panel-title">
              <Users size={20} />
              <h2>Playing XI & substitutes</h2>
            </div>
            <div className="segmented team-segments">
              {[values?.teamA, values?.teamB].map((name, index) => (
                <button
                  key={index}
                  className={teamTab === index ? "active" : ""}
                  onClick={() => setTeamTab(index)}
                >
                  {name}
                  <span>
                    {
                      squads[index].filter((player) => player.name.trim())
                        .length
                    }
                    /{squads[index].length}
                  </span>
                </button>
              ))}
            </div>
            <div className="squad-head">
              <span>PLAYER</span>
              <span>JERSEY</span>
            </div>
            <div className="squad-list">
              {squads[teamTab].map((player, index) => (
                <div className="squad-row" key={player.id}>
                  <span className="squad-number">
                    {player.substitute
                      ? "S"
                      : String(index + 1).padStart(2, "0")}
                  </span>
                  <input
                    aria-label={`Player ${index + 1} name`}
                    placeholder={
                      player.substitute ? "Substitute name" : "Player name"
                    }
                    value={player.name}
                    maxLength={80}
                    onChange={(event) =>
                      updatePlayer(index, "name", event.target.value)
                    }
                  />
                  <input
                    aria-label={`Player ${index + 1} jersey number`}
                    placeholder="#"
                    maxLength={5}
                    value={player.jersey ?? ""}
                    onChange={(event) =>
                      updatePlayer(index, "jersey", event.target.value)
                    }
                  />
                  {player.substitute && (
                    <button
                      className="icon-button"
                      aria-label="Remove substitute"
                      onClick={() =>
                        setSquads(
                          (current) =>
                            current.map((squad, team) =>
                              team === teamTab
                                ? squad.filter((item) => item.id !== player.id)
                                : squad,
                            ) as [Player[], Player[]],
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <Button
              variant="ghost"
              disabled={squads[teamTab].length >= 25}
              onClick={() =>
                setSquads(
                  (current) =>
                    current.map((squad, team) =>
                      team === teamTab
                        ? [
                            ...squad,
                            {
                              id: crypto.randomUUID(),
                              name: "",
                              substitute: true,
                            },
                          ]
                        : squad,
                    ) as [Player[], Player[]],
                )
              }
            >
              <Plus size={16} /> Add substitute
            </Button>
            <div className="team-role-fields form-grid">
              {(
                [
                  ["captainId", "Captain"],
                  ["keeperId", "Wicketkeeper"],
                ] as const
              ).map(([field, label]) => (
                <label key={field}>
                  {label}
                  <select
                    aria-label={label}
                    value={roles[teamTab][field]}
                    onChange={(event) =>
                      setRoles(
                        (current) =>
                          current.map((role, index) =>
                            index === teamTab
                              ? { ...role, [field]: event.target.value }
                              : role,
                          ) as typeof current,
                      )
                    }
                  >
                    <option value="">Select {label.toLowerCase()}</option>
                    {squads[teamTab]
                      .filter((player) => !player.substitute)
                      .map((player, index) => (
                        <option key={player.id} value={player.id}>
                          {player.name.trim() || `Player ${index + 1}`}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-footer">
              <Button variant="ghost" onClick={() => setStep(0)}>
                <ArrowLeft size={16} /> Details
              </Button>
              {teamTab === 0 ? (
                <Button onClick={() => setTeamTab(1)}>
                  Next team <ArrowRight size={16} />
                </Button>
              ) : (
                <Button onClick={validateSquads}>
                  Continue to toss <ArrowRight size={16} />
                </Button>
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="panel-title">
              <Flag size={20} />
              <h2>The toss</h2>
            </div>
            <label>
              Toss winner
              <div className="toss-options">
                {[values?.teamA, values?.teamB].map((name, index) => (
                  <button
                    key={index}
                    className={tossWinner === index ? "selected" : ""}
                    onClick={() => setTossWinner(index)}
                  >
                    <Trophy size={24} />
                    <strong>{name}</strong>
                    {tossWinner === index && <Check size={16} />}
                  </button>
                ))}
              </div>
            </label>
            <label>
              Chose to
              <div className="segmented decision-segments">
                <button
                  className={decision === "bat" ? "active" : ""}
                  onClick={() => setDecision("bat")}
                >
                  Bat first
                </button>
                <button
                  className={decision === "bowl" ? "active" : ""}
                  onClick={() => setDecision("bowl")}
                >
                  Bowl first
                </button>
              </div>
            </label>
            <div className="toss-summary">
              <Flag size={18} />
              <span>
                {tossWinner === 0 ? values?.teamA : values?.teamB} won the toss
                and elected to {decision}.<br />
              </span>
            </div>
            <OpeningBattersFields
              teamName={
                battingIndex === 0
                  ? (values?.teamA ?? "Team A")
                  : (values?.teamB ?? "Team B")
              }
              players={squads[battingIndex]}
              value={openingPairs[battingIndex]}
              onChange={(selection) =>
                setOpeningPairs(
                  (current) =>
                    current.map((pair, index) =>
                      index === battingIndex ? selection : pair,
                    ) as [OpeningBatters, OpeningBatters],
                )
              }
            />
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-footer">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft size={16} /> Teams
              </Button>
              <Button
                onClick={start}
                disabled={
                  !openingPairs[battingIndex].strikerId ||
                  !openingPairs[battingIndex].nonStrikerId
                }
              >
                Let&apos;s play <ArrowRight size={16} />
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
