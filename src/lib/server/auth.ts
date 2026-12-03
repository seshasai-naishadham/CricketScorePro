import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export function authorize(
  request: Request,
): { workspaceId: string } | { response: NextResponse } {
  const expected = process.env.MATCH_API_KEY;
  if (!expected || !process.env.DATABASE_URL)
    return {
      response: NextResponse.json(
        {
          error:
            "Cloud archive is not configured. Local scoring remains available.",
        },
        { status: 503 },
      ),
    };
  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const actualHash = createHash("sha256").update(token).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(actualHash, expectedHash))
    return {
      response: NextResponse.json(
        { error: "Invalid workspace archive key." },
        { status: 401 },
      ),
    };
  return { workspaceId: expectedHash.toString("hex").slice(0, 32) };
}
export const noStore = { "Cache-Control": "no-store" };
export function apiError(error: unknown) {
  console.error(
    "Match archive request failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  return NextResponse.json(
    {
      error:
        "The archive is temporarily unavailable. Your local match is unaffected.",
    },
    { status: 503, headers: noStore },
  );
}
