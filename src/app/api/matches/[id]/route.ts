import { NextResponse } from "next/server";
import { z } from "zod";
import { db, matchData } from "@/lib/server/db";
import { apiError, authorize, noStore } from "@/lib/server/auth";
import { matchSchema } from "@/lib/schemas";
import type { Match } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";
export async function GET(request: Request, context: Context) {
  const auth = authorize(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  try {
    const match = await db.matchRecord.findFirst({
      where: { id, workspaceId: auth.workspaceId },
      select: { snapshot: true, revision: true, updatedAt: true },
    });
    if (!match)
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    return NextResponse.json(
      {
        match: match.snapshot,
        revision: match.revision,
        updatedAt: match.updatedAt,
      },
      { headers: noStore },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request, context: Context) {
  const auth = authorize(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > 5_000_000)
      return NextResponse.json(
        { error: "Match exceeds the 5 MB limit." },
        { status: 413 },
      );
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    }
    const parsed = z
      .object({ match: matchSchema, revision: z.number().int().positive() })
      .safeParse(body);
    if (!parsed.success || parsed.data.match.id !== id)
      return NextResponse.json(
        { error: "Invalid match or revision." },
        { status: 422 },
      );
    const { match, revision } = parsed.data;
    const result = await db.$transaction(
      async (tx) => {
        const claimed = await tx.matchRecord.updateMany({
          where: { id, workspaceId: auth.workspaceId, revision },
          data: { revision: { increment: 1 } },
        });
        if (!claimed.count) return null;
        await tx.matchTeam.deleteMany({ where: { matchId: id } });
        await tx.inningsRecord.deleteMany({ where: { matchId: id } });
        return tx.matchRecord.update({
          where: { id },
          data: matchData(match as Match),
          select: { id: true, revision: true },
        });
      },
      { timeout: 15000 },
    );
    return result
      ? NextResponse.json(result, { headers: noStore })
      : NextResponse.json(
          {
            error:
              "Archive conflict. Load the latest revision before overwriting.",
          },
          { status: 409 },
        );
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const auth = authorize(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  const revision = Number(request.headers.get("if-match"));
  if (!Number.isInteger(revision) || revision < 1)
    return NextResponse.json(
      { error: "Supply the current revision in If-Match." },
      { status: 428 },
    );
  try {
    const deleted = await db.matchRecord.deleteMany({
      where: { id, workspaceId: auth.workspaceId, revision },
    });
    return deleted.count
      ? new NextResponse(null, { status: 204 })
      : NextResponse.json(
          { error: "Match missing or revision conflict." },
          { status: 409 },
        );
  } catch (error) {
    return apiError(error);
  }
}
