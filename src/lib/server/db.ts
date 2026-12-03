import { PrismaClient, Prisma } from "@prisma/client";
import type { Match } from "../types";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const db = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export function matchData(match: Match) {
  return {
    name: match.name,
    venue: match.venue,
    date: new Date(`${match.date}T12:00:00Z`),
    overs: match.overs,
    status: match.status,
    snapshot: JSON.parse(JSON.stringify(match)) as Prisma.InputJsonValue,
    teams: {
      create: match.teams.map((team) => ({
        clientKey: team.id,
        name: team.name,
        shortName: team.shortName,
        players: {
          create: team.players.map((player, position) => ({
            clientKey: player.id,
            name: player.name,
            jersey: player.jersey,
            substitute: player.substitute ?? false,
            position,
          })),
        },
      })),
    },
    innings: {
      create: match.innings.map((innings, index) => ({
        number: index + 1,
        battingTeamKey: innings.battingTeamId,
        bowlingTeamKey: innings.bowlingTeamId,
        declared: innings.declared,
        closed: innings.closed,
        deliveries: {
          create: innings.deliveries.map((ball, sequence) => ({
            clientKey: ball.id,
            sequence,
            strikerKey: ball.strikerId,
            bowlerKey: ball.bowlerId,
            runs: ball.runs,
            extra: ball.extra,
            dismissal: ball.dismissal,
            payload: JSON.parse(JSON.stringify(ball)) as Prisma.InputJsonValue,
          })),
        },
      })),
    },
  };
}
