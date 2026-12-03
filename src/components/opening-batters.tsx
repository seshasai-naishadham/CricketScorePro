"use client";

import type { OpeningBatters, Player } from "@/lib/types";

export function OpeningBattersFields({
  teamName,
  players,
  value,
  onChange,
}: {
  teamName: string;
  players: Player[];
  value: OpeningBatters;
  onChange: (selection: OpeningBatters) => void;
}) {
  const starters = players.filter((player) => !player.substitute);
  return (
    <fieldset className="opening-selection">
      <legend>Opening batters · {teamName}</legend>
      <div className="form-grid">
        <label>
          On strike
          <select
            aria-label="Opening striker"
            value={value.strikerId}
            onChange={(event) =>
              onChange({ ...value, strikerId: event.target.value })
            }
          >
            <option value="">Select striker</option>
            {starters.map((player) => (
              <option
                key={player.id}
                value={player.id}
                disabled={player.id === value.nonStrikerId}
              >
                {player.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Non-striker
          <select
            aria-label="Opening non-striker"
            value={value.nonStrikerId}
            onChange={(event) =>
              onChange({ ...value, nonStrikerId: event.target.value })
            }
          >
            <option value="">Select non-striker</option>
            {starters.map((player) => (
              <option
                key={player.id}
                value={player.id}
                disabled={player.id === value.strikerId}
              >
                {player.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}
