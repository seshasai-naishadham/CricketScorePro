import { z } from "zod";

export const setupSchema = z
  .object({
    name: z.string().trim().min(3, "Enter a match name.").max(100),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a match date."),
    venue: z.string().trim().min(2, "Enter a venue.").max(150),
    overs: z.number().int().min(1).max(200),
    teamA: z.string().trim().min(2, "Enter a team name.").max(60),
    teamB: z.string().trim().min(2, "Enter a team name.").max(60),
  })
  .refine((value) => value.teamA.toLowerCase() !== value.teamB.toLowerCase(), {
    message: "Teams must have different names.",
    path: ["teamB"],
  });
export type SetupValues = z.infer<typeof setupSchema>;

const playerSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  jersey: z.string().max(5).optional(),
  substitute: z.boolean().optional(),
});
const teamSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(2).max(60),
    shortName: z.string().min(1).max(5),
    players: z.array(playerSchema).min(11).max(25),
    captainId: z.string().min(1).optional(),
    keeperId: z.string().min(1).optional(),
  })
  .refine(
    (team) => team.players.filter((player) => !player.substitute).length === 11,
    "Exactly eleven starting players are required.",
  )
  .refine(
    (team) =>
      [team.captainId, team.keeperId].every(
        (id) =>
          !id ||
          team.players.some((player) => player.id === id && !player.substitute),
      ),
    "The captain and keeper must belong to the playing XI.",
  );
const deliverySchema = z.object({
  id: z.string(),
  strikerId: z.string(),
  nonStrikerId: z.string(),
  bowlerId: z.string(),
  timestamp: z.string(),
  runs: z.number().int().min(0).max(6),
  extra: z.enum(["wide", "noBall", "bye", "legBye"]).optional(),
  noBallExtra: z.enum(["bye", "legBye"]).optional(),
  dismissal: z
    .enum([
      "Bowled",
      "Caught",
      "LBW",
      "Run Out",
      "Stumped",
      "Hit Wicket",
      "Retired Hurt",
    ])
    .optional(),
  dismissedId: z.string().optional(),
  fielderId: z.string().optional(),
  incomingId: z.string().optional(),
  completedRuns: z.number().int().min(0).max(6).optional(),
});
export const matchSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(3).max(100),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    venue: z.string().min(2).max(150),
    overs: z.number().int().min(1).max(200),
    teams: z.tuple([teamSchema, teamSchema]),
    tossWinnerId: z.string().min(1),
    tossDecision: z.enum(["bat", "bowl"]),
    innings: z
      .array(
        z.object({
          battingTeamId: z.string(),
          bowlingTeamId: z.string(),
          openingStrikerId: z.string(),
          openingNonStrikerId: z.string(),
          currentBowlerId: z.string(),
          currentKeeperId: z.string().min(1).optional(),
          deliveries: z.array(deliverySchema).max(5000),
          strikeSwaps: z
            .array(z.number().int().min(0).max(5000))
            .max(5001)
            .optional(),
          declared: z.boolean(),
          closed: z.boolean(),
        }),
      )
      .min(1)
      .max(2),
    status: z.enum(["live", "break", "complete"]),
    noResult: z.boolean().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
    isDemo: z.boolean().optional(),
  })
  .superRefine((match, context) => {
    const teamIds = new Set(match.teams.map((team) => team.id));
    const playerIds = match.teams.flatMap((team) =>
      team.players.map((player) => player.id),
    );
    if (
      teamIds.size !== 2 ||
      new Set(playerIds).size !== playerIds.length ||
      !teamIds.has(match.tossWinnerId)
    )
      context.addIssue({
        code: "custom",
        message: "Invalid team or player identifiers.",
      });
    for (const innings of match.innings) {
      const batting = match.teams.find(
        (team) => team.id === innings.battingTeamId,
      );
      const bowling = match.teams.find(
        (team) => team.id === innings.bowlingTeamId,
      );
      const battingIds = new Set(
        batting?.players
          .filter((player) => !player.substitute)
          .map((player) => player.id),
      );
      const bowlingIds = new Set(
        bowling?.players
          .filter((player) => !player.substitute)
          .map((player) => player.id),
      );
      if (
        !batting ||
        !bowling ||
        batting.id === bowling.id ||
        !battingIds.has(innings.openingStrikerId) ||
        !battingIds.has(innings.openingNonStrikerId) ||
        innings.openingStrikerId === innings.openingNonStrikerId ||
        !bowlingIds.has(innings.currentBowlerId) ||
        (innings.currentKeeperId && !bowlingIds.has(innings.currentKeeperId))
      )
        context.addIssue({
          code: "custom",
          message: "Invalid innings lineup.",
        });
      for (const ball of innings.deliveries) {
        if (
          !battingIds.has(ball.strikerId) ||
          !battingIds.has(ball.nonStrikerId) ||
          !bowlingIds.has(ball.bowlerId) ||
          (ball.incomingId && !battingIds.has(ball.incomingId))
        )
          context.addIssue({
            code: "custom",
            message: "A delivery references an invalid player.",
          });
      }
    }
  });
