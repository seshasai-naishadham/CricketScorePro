"use client";

import { useState } from "react";
import { inningsInsights, oversLabel, playerName, teamById } from "@/lib/scoring";
import type { Match } from "@/lib/types";

type Insight = "partnerships" | "worm" | "runrate" | "manhattan";
const views: { id: Insight; label: string }[] = [
  { id: "partnerships", label: "Partnerships" },
  { id: "worm", label: "Worm" },
  { id: "runrate", label: "Run rate" },
  { id: "manhattan", label: "Manhattan" },
];

export function MatchInsights({ match }: { match: Match }) {
  const [view, setView] = useState<Insight>("partnerships");
  const [selectedInnings, setSelectedInnings] = useState(0);
  const data = match.innings.map((innings) => ({
    team: teamById(match, innings.battingTeamId),
    ...inningsInsights(innings),
  }));
  const selected = data[Math.min(selectedInnings, data.length - 1)];
  const maxOvers = Math.max(1, ...data.map((innings) => innings.overs.length));
  const graphView = view === "partnerships" ? "worm" : view;
  const value = (over: (typeof data)[number]["overs"][number]) =>
    graphView === "worm" ? over.score : graphView === "runrate" ? over.rate : over.runs;
  const maxValue = Math.max(1, ...data.flatMap((innings) => innings.overs.map(value)));
  const graphWidth = Math.max(600, maxOvers * 36 + 60);
  const plotWidth = graphWidth - 60;
  const x = (over: number) => 45 + (over / maxOvers) * plotWidth;
  const y = (amount: number) => 215 - (amount / maxValue) * 180;

  return (
    <section className="score-panel match-insights">
      <div className="panel-heading"><h3>Match insights</h3></div>
      <div className="insight-tabs" role="tablist" aria-label="Insight views">
        {views.map((item) => (
          <button key={item.id} role="tab" aria-selected={view === item.id}
            className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>{item.label}</button>
        ))}
      </div>
      {view === "partnerships" ? (
        <>
          <div className="insight-innings segmented" aria-label="Select innings">
            {data.map((innings, index) => (
              <button key={innings.team.id} className={selected === innings ? "active" : ""}
                aria-pressed={selected === innings} onClick={() => setSelectedInnings(index)}>{innings.team.shortName}</button>
            ))}
          </div>
          {selected.partnerships.length ? (
            <div className="table-scroll"><table className="score-table insight-table">
              <thead><tr><th>Partnership</th><th>Start</th><th>End</th><th>Runs</th><th>Balls</th><th>Run rate</th><th>Status</th></tr></thead>
              <tbody>{selected.partnerships.map((partnership, index) => (
                <tr key={index}><td>{partnership.players.map((id) => playerName(match, id)).join(" & ")}</td>
                  <td>{partnership.startScore}/{partnership.startWickets}</td><td>{partnership.endScore}/{partnership.endWickets}</td>
                  <td className="runs-cell">{partnership.runs}</td><td>{partnership.balls}</td>
                  <td>{partnership.balls ? (partnership.runs * 6 / partnership.balls).toFixed(2) : "-"}</td>
                  <td>{partnership.ended ? "Ended" : "Unbroken"}</td></tr>
              ))}</tbody>
            </table></div>
          ) : <p className="insight-empty">No deliveries recorded yet.</p>}
        </>
      ) : data.some((innings) => innings.overs.length) ? (
        <>
          <div className="insight-legend">{data.map((innings, index) => (
            <span key={innings.team.id}><i className={`insight-key team-${index}`} />{innings.team.name}</span>
          ))}{view !== "runrate" && <span><i className="insight-key wicket-key" />Wicket</span>}</div>
          <div className="insight-chart-scroll">
            <svg className="insight-chart" viewBox={`0 0 ${graphWidth} 250`} style={{ minWidth: graphWidth }}
              role="img" aria-label={`${views.find((item) => item.id === view)?.label} by over`}>
              {[0, 0.5, 1].map((fraction) => <g key={fraction}>
                <line x1="45" x2={graphWidth - 15} y1={y(maxValue * fraction)} y2={y(maxValue * fraction)} className="insight-gridline" />
                <text x="38" y={y(maxValue * fraction) + 4} textAnchor="end">{(maxValue * fraction).toFixed(graphView === "runrate" ? 1 : 0)}</text>
              </g>)}
              {Array.from({ length: maxOvers }, (_, index) => <text key={index} x={x(index + (graphView === "manhattan" ? 0.5 : 1))} y="235" textAnchor="middle">{index + 1}</text>)}
              {data.map((innings, teamIndex) => graphView === "manhattan" ? (
                <g key={innings.team.id} className={`insight-series team-${teamIndex}`}>
                  {innings.overs.map((over, index) => {
                    const barWidth = Math.min(12, plotWidth / maxOvers / (data.length + 1));
                    const barX = x(index + 0.5) + (teamIndex - data.length / 2) * barWidth;
                    const wickets = innings.wickets.filter((wicket) => wicket.overIndex === index);
                    return <g key={index}>
                      <rect x={barX} y={y(over.runs)} width={barWidth - 1} height={215 - y(over.runs)}><title>{`${innings.team.name}, over ${index + 1}: ${over.runs} runs`}</title></rect>
                      {wickets.length > 0 && <text className="insight-wicket-label" x={barX + (barWidth - 1) / 2} y={y(over.runs) - 5} textAnchor="middle">
                        {wickets.length > 1 ? `W${wickets.length}` : "W"}<title>{wickets.map((wicket) => `${playerName(match, wicket.playerId)} ${wicket.score}/${wicket.number} (${oversLabel(wicket.balls)})`).join(", ")}</title>
                      </text>}
                    </g>;
                  })}
                </g>
              ) : <g key={innings.team.id} className={`insight-series team-${teamIndex}`}>
                <polyline points={[[45, 215], ...(graphView === "worm" ? innings.worm.map((ball) => [x(ball.balls / 6), y(ball.score)]) : innings.overs.map((over) => [x(over.balls / 6), y(value(over))]))].map((point) => point.join(",")).join(" ")} fill="none" strokeWidth="2.5" />
                {innings.overs.map((over, index) => <circle key={index} cx={x(over.balls / 6)} cy={y(value(over))} r="3"><title>{`${innings.team.name}, ${oversLabel(over.balls)} overs: ${value(over).toFixed(graphView === "runrate" ? 2 : 0)}`}</title></circle>)}
                {graphView === "worm" && innings.wickets.map((wicket) => <circle key={wicket.number} className="insight-wicket" cx={x(wicket.balls / 6)} cy={y(wicket.score)} r="5"><title>{`${innings.team.name}: ${playerName(match, wicket.playerId)}, ${wicket.score}/${wicket.number} (${oversLabel(wicket.balls)})`}</title></circle>)}
              </g>)}
            </svg>
          </div>
          <p className="insight-axis">Over</p>
        </>
      ) : <p className="insight-empty">No deliveries recorded yet.</p>}
    </section>
  );
}