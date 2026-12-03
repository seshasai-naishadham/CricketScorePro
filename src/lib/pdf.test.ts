import { readFile } from "node:fs/promises";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFPage, PDFRawStream } from "pdf-lib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDemo } from "./demo";
import {
  buildScorebookInnings,
  fitScorebookEntrySize,
  formatScorebookMarks,
  generateScoreSheet,
} from "./pdf";
import { createInnings, recordBall } from "./scoring";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Australian-style score sheet", () => {
  it("draws large innings-end markers and orange section headers", async () => {
    vi.stubGlobal("fetch", async (path: string) => new Response(await readFile(`public${path}`)));
    const text = vi.spyOn(PDFPage.prototype, "drawText");
    const rectangles = vi.spyOn(PDFPage.prototype, "drawRectangle");
    await generateScoreSheet(createDemo());
    const markers = text.mock.calls.filter(([value]) => value === ">>");
    expect(markers.length).toBe(2);
    for (const [, options] of markers) {
      expect(options?.size).toBeGreaterThan(9);
      expect(options!.font!.heightAtSize(options!.size!)).toBeCloseTo(16);
    }
    for (const marker of markers) {
      const markerIndex = text.mock.calls.indexOf(marker);
      const wicket = text.mock.calls.slice(0, markerIndex).findLast(([value]) => value.endsWith("W"));
      expect(wicket).toBeDefined();
      const [value, options] = wicket!;
      const wicketEnd = options!.x! + options!.font!.widthOfTextAtSize(value, options!.size!);
      expect(marker[1]!.x! - wicketEnd).toBeCloseTo(2);
    }
    expect(rectangles.mock.calls.some(([options]) =>
      options?.color?.type === "RGB" && options.color.red === 0.98 && options.color.green === 0.57,
    )).toBe(true);
  });
  it("appends partnership scores and wicket-marked charts", async () => {
    vi.stubGlobal("fetch", async (path: string) => new Response(await readFile(`public${path}`)));
    const text = vi.spyOn(PDFPage.prototype, "drawText");
    const circles = vi.spyOn(PDFPage.prototype, "drawCircle");
    const pdf = await PDFDocument.load(await generateScoreSheet(createDemo()));
    expect(pdf.getPageCount()).toBe(3);
    const values = text.mock.calls.map(([value]) => value);
    expect(values).toEqual(expect.arrayContaining([
      "MATCH INSIGHTS - PARTNERSHIPS", "START", "END", "0/0", "22/1",
      "MATCH INSIGHTS - OVER-BY-OVER CHARTS", "WORM", "RUN RATE", "MANHATTAN", "W",
    ]));
    expect(circles).toHaveBeenCalledTimes(3);
  });
  it("enlarges single entries to use their box while respecting width and height", () => {
    const font = {
      widthOfTextAtSize: (value: string, size: number) =>
        (value.length * size) / 2,
    };
    const runsSize = fitScorebookEntrySize("128*", 30, 18, 7, font);
    expect(runsSize).toBeGreaterThan(7);
    expect(font.widthOfTextAtSize("128*", runsSize)).toBeLessThanOrEqual(24);
    expect(runsSize + 2).toBeLessThanOrEqual(18);
    const totalSize = fitScorebookEntrySize("321 / 4", 65, 12, 6, font);
    expect(totalSize).toBeGreaterThan(6);
    expect(totalSize + 2).toBeLessThanOrEqual(12);
  });
  it("keeps multi-entry cells compact and leaves oversized values to the existing wrap fitter", () => {
    const font = {
      widthOfTextAtSize: (value: string, size: number) =>
        (value.length * size) / 2,
    };
    expect(fitScorebookEntrySize("4: 5\n6: 2", 25, 18, 7, font)).toBe(7);
    expect(fitScorebookEntrySize("123456789", 18, 9, 6, font)).toBe(6);
    expect(fitScorebookEntrySize("", 30, 18, 7, font)).toBe(7);
  });
  it("exports A4 pages with embedded fonts within two seconds", async () => {
    vi.stubGlobal(
      "fetch",
      async (path: string) => new Response(await readFile(`public${path}`)),
    );
    const start = performance.now();
    const bytes = await generateScoreSheet(createDemo());
    const elapsed = performance.now() - start;
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(3);
    for (const page of pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(841.89, 1);
      expect(page.getHeight()).toBeCloseTo(595.28, 1);
    }
    const fonts = pdf
      .getPages()[0]
      .node.Resources()
      ?.lookup(PDFName.of("Font"), PDFDict);
    expect(fonts?.keys().length).toBeGreaterThanOrEqual(3);
    expect(
      fonts
        ?.keys()
        .map((key) =>
          fonts.lookup(key, PDFDict).get(PDFName.of("BaseFont"))?.toString(),
        )
        .join(" "),
    ).toContain("PatrickHandSC-Regular");
    for (const key of fonts!.keys()) {
      const font = fonts!.lookup(key, PDFDict);
      const descendants = font.lookup(PDFName.of("DescendantFonts"), PDFArray);
      const descriptor = descendants
        .lookup(0, PDFDict)
        .lookup(PDFName.of("FontDescriptor"), PDFDict);
      expect(
        descriptor.has(PDFName.of("FontFile2")) ||
          descriptor.has(PDFName.of("FontFile3")),
      ).toBe(true);
      if (
        font
          .get(PDFName.of("BaseFont"))
          ?.toString()
          .includes("PatrickHandSC-Regular")
      ) {
        const fontFile = descriptor.lookup(PDFName.of("FontFile2"));
        expect(fontFile).toBeInstanceOf(PDFRawStream);
        if (!(fontFile instanceof PDFRawStream))
          throw new Error("Missing embedded handwriting font stream.");
        expect(fontFile.getContents().byteLength).toBeGreaterThan(50_000);
      }
    }
    expect(elapsed).toBeLessThan(2000);
    expect(pdf.getTitle()).toContain("Official match score sheet");
    expect(pdf.getSubject()).toContain("cumulative run tally");
  });
  it("paginates both innings", async () => {
    const match = createDemo();
    match.innings.push(createInnings(match.teams[1], match.teams[0]));
    match.status = "complete";
    const pdf = await PDFDocument.load(await generateScoreSheet(match));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(2);
  });
  it("builds traditional batting strokes and cumulative over records from deliveries", () => {
    const match = createDemo();
    const data = buildScorebookInnings(match, 0);
    expect(
      data.batting.reduce((total, batter) => total + batter.marks.length, 0),
    ).toBe(
      match.innings[0].deliveries.filter(
        (ball) => ball.extra !== "wide" && ball.dismissal !== "Retired Hurt",
      ).length,
    );
    expect(data.overs.at(-1)?.score).toBe(data.stats.runs);
    expect(data.overs.at(-1)?.totalWickets).toBe(data.stats.wickets);
    expect(
      data.bowling.reduce((total, bowler) => total + bowler.overs.length, 0),
    ).toBe(data.overs.length);
  });
  it("retains wide and no-ball notation when a run out occurs", () => {
    let match = createDemo();
    match.innings[0].deliveries = [];
    match = recordBall(match, { runs: 0, extra: "wide" });
    match = recordBall(match, {
      runs: 2,
      extra: "noBall",
      dismissal: "Run Out",
      incomingId: "m2",
    });
    const data = buildScorebookInnings(match, 0);
    expect(data.overs[0].marks).toEqual(["wd", "2nbRO"]);
    expect(data.batting[0].marks).toEqual(["2nbW"]);
    expect(data.bowling[0].wides).toBe(1);
    expect(data.bowling[0].noBalls).toBe(1);
    expect(data.stats.balls).toBe(0);
  });
  it("highlights real boundaries and wickets, without highlighting four byes or leg byes", () => {
    let match = createDemo();
    match.innings[0].deliveries = [];
    for (const ball of [
      { runs: 4 },
      { runs: 6 },
      { runs: 4, extra: "bye" as const },
      { runs: 4, extra: "legBye" as const },
      { runs: 0, dismissal: "Bowled" as const, incomingId: "m2" },
    ])
      match = recordBall(match, ball);
    const data = buildScorebookInnings(match, 0);
    expect(data.overs[0].strokeMarks.map((mark) => mark.green)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(data.batting[0].strokeMarks.map((mark) => mark.green)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(data.overs[0].strokeMarks.at(-1)?.red).toBe(true);
  });
  it("pairs consecutive dots without overlapping pairs", () => {
    const render = (value: string) => formatScorebookMarks(
      [...value].map((text) => ({ text, red: false })),
    ).map((mark) => mark.text).join("").replaceAll(" ", "");
    expect(render("....")).toBe("::");
    expect(render(".1..")).toBe(".1:");
    expect(render(".....")).toBe("::.");
  });
  it("keeps the innings marker after the wicket for a long batting innings", async () => {
    vi.stubGlobal("fetch", async (path: string) => new Response(await readFile(`public${path}`)));
    let match = createDemo();
    match.overs = 50;
    match.innings[0].deliveries = [];
    for (let position = 0; position < 294; position++) {
      match.innings[0].currentBowlerId = `s${Math.floor(position / 6) % 5}`;
      match = recordBall(match, { runs: 0 });
    }
    match.innings[0].currentBowlerId = "s4";
    match = recordBall(match, { runs: 0, dismissal: "Bowled", incomingId: "m2" });
    const text = vi.spyOn(PDFPage.prototype, "drawText");
    await generateScoreSheet(match);
    const markerIndex = text.mock.calls.findIndex(([value]) => value === ">>");
    const marker = text.mock.calls[markerIndex][1]!;
    const wicket = text.mock.calls.slice(0, markerIndex).findLast(([value]) => value.endsWith("W"))!;
    const wicketEnd = wicket[1]!.x! + wicket[1]!.font!.widthOfTextAtSize(wicket[0], wicket[1]!.size!);
    expect(marker.x! - wicketEnd).toBeCloseTo(2);
  });
  it("continues a full 50-over innings and a large run tally without dropping deliveries", async () => {
    let match = createDemo();
    match.overs = 50;
    match.innings[0].deliveries = [];
    for (let position = 0; position < 300; position++) {
      match.innings[0].currentBowlerId = `s${Math.floor(position / 6) % 5}`;
      match = recordBall(match, { runs: 6 });
    }
    const data = buildScorebookInnings(match, 0);
    expect(data.stats.runs).toBe(1800);
    expect(
      data.batting.reduce((total, batter) => total + batter.marks.length, 0),
    ).toBe(300);
    const start = performance.now();
    const pdf = await PDFDocument.load(await generateScoreSheet(match));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(5);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
