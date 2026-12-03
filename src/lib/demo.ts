import type { Match, Team } from "./types";
import { createInnings, recordBall } from "./scoring";

export function createDemo(): Match {
  const names = [
    [
      "Oliver Mitchell",
      "Jack Williams",
      "James Anderson",
      "Harry Thompson",
      "William Clarke",
      "Noah Taylor",
      "Charlie Wilson",
      "Thomas Harris",
      "Leo Robinson",
      "Oscar Martin",
      "Henry Walker",
    ],
    [
      "Liam Patterson",
      "Ethan Campbell",
      "Lucas Bennett",
      "Mason Cooper",
      "Alexander Scott",
      "Joshua Turner",
      "Benjamin Wright",
      "Samuel Edwards",
      "Jacob Collins",
      "Archie Stewart",
      "Maxwell Parker",
    ],
  ];
  const teams: [Team, Team] = [
    {
      id: "melbourne",
      name: "Melbourne CC",
      shortName: "MCC",
      players: names[0].map((name, index) => ({
        id: `m${index}`,
        name,
        jersey: String(index + 1),
      })),
    },
    {
      id: "sydney",
      name: "Sydney Sixers",
      shortName: "SYS",
      players: names[1].map((name, index) => ({
        id: `s${index}`,
        name,
        jersey: String(index + 1),
      })),
    },
  ];
  let match: Match = {
    id: "4c641955-c630-4cd7-8154-c94472be9b4f",
    name: "Saturday Premier League",
    date: "2026-12-05",
    venue: "Melbourne Cricket Ground",
    overs: 20,
    teams,
    tossWinnerId: "melbourne",
    tossDecision: "bat",
    innings: [createInnings(...teams)],
    status: "live",
    createdAt: "2026-12-05T03:30:00Z",
    updatedAt: "2026-12-05T04:15:00Z",
    isDemo: true,
  };
  const pattern = [
    0, 1, 4, 0, 2, 1, 1, 0, 0, 4, 1, 0, 2, 1, 0, 1, 4, 0, 0, 6, 1, 1, 0, 0, 4,
    0, 2, 1, 0, 1, 1, 0, 4, 0, 1, 0, 1, 2, 0, 4, 0, 1, 0, 1, 6, 0, 1, 0, 4, 1,
    0, 0, 2, 1, 1, 0, 4, 0, 1, 1, 4, 1,
  ];
  pattern.forEach((runs, index) => {
    if (index % 6 === 0)
      match.innings[0].currentBowlerId = `s${Math.floor(index / 6) % 4}`;
    if (index === 17 || index === 38)
      match = recordBall(match, {
        runs: 0,
        dismissal: index === 17 ? "Caught" : "Bowled",
        incomingId: index === 17 ? "m2" : "m3",
        fielderId: index === 17 ? "s4" : undefined,
      });
    else match = recordBall(match, { runs });
  });
  return match;
}
