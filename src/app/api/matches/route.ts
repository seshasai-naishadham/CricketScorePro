import { NextResponse } from "next/server";
import { db, matchData } from "@/lib/server/db";
import { apiError, authorize, noStore } from "@/lib/server/auth";
import { matchSchema } from "@/lib/schemas";
import type { Match } from "@/lib/types";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const auth = authorize(request);
  if ("response" in auth) return auth.response;
  try {
    const url = new URL(request.url);
    const page = Math.max(
      1,
      Math.min(10000, Number(url.searchParams.get("page")) || 1),
    );
    const [matches, total] = await db.$transaction([
      db.matchRecord.findMany({
        where: { workspaceId: auth.workspaceId },
        select: {
          id: true,
          name: true,
          venue: true,
          date: true,
          status: true,
          revision: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 25,
        skip: (Math.floor(page) - 1) * 25,
      }),
      db.matchRecord.count({ where: { workspaceId: auth.workspaceId } }),
    ]);
    return NextResponse.json(
      { matches, total, page: Math.floor(page), pageSize: 25 },
      { headers: noStore },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const auth = authorize(request);
  if ("response" in auth) return auth.response;
  if (Number(request.headers.get("content-length")) > 5_000_000)
    return NextResponse.json(
      { error: "Match exceeds the 5 MB limit." },
      { status: 413 },
    );
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > 5_000_000)
      return NextResponse.json(
        { error: "Match exceeds the 5 MB limit." },
        { status: 413 },
      );
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    }
    const parsed = matchSchema.safeParse(data);
    if (!parsed.success)
      return NextResponse.json(
        { error: "Invalid match.", issues: parsed.error.issues },
        { status: 422 },
      );
    const existing = await db.matchRecord.findUnique({
      where: { id: parsed.data.id },
      select: { id: true },
    });
    if (existing)
      return NextResponse.json(
        { error: "Match already archived. Use PUT with its current revision." },
        { status: 409 },
      );
    const created = await db.matchRecord.create({
      data: {
        id: parsed.data.id,
        workspaceId: auth.workspaceId,
        ...matchData(parsed.data as Match),
      },
      select: { id: true, revision: true },
    });
    return NextResponse.json(created, { status: 201, headers: noStore });
  } catch (error) {
    return apiError(error);
  }
}
