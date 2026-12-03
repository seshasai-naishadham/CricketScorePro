import { PDFDocument, rgb, type PDFPage, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Delivery, Match } from "./types";
import {
  ballTotal,
  currentOver,
  isLegal,
  inningsInsights,
  matchResult,
  oversLabel,
  playerName,
  playerLabel,
  statsFor,
  teamById,
} from "./scoring";
import { formatDate } from "./utils";

let fontBytes: Promise<ArrayBuffer[]> | undefined;
const black = rgb(0, 0, 0);
const red = rgb(0.82, 0.06, 0.12);
const green = rgb(0.04, 0.43, 0.22);
const blue = rgb(0.08, 0.25, 0.68);
const orange = rgb(0.98, 0.57, 0.10);
const paleOrange = rgb(1, 0.91, 0.79);
type ScorebookMark = { text: string; red: boolean; green?: boolean };
const width = 841.89;
const height = 595.28;
const margin = 22;

export function formatScorebookMarks(marks: ScorebookMark[]) {
  const formatted: ScorebookMark[] = [];
  for (let index = 0; index < marks.length; index++) {
    const mark = marks[index];
    if (formatted.length) formatted.push({ text: " ", red: false });
    if (mark.text === "." && marks[index + 1]?.text === ".") {
      formatted.push({ text: ":", red: false });
      index++;
    } else formatted.push(mark);
  }
  return formatted;
}

export function fitScorebookEntrySize(
  value: string,
  cellWidth: number,
  cellHeight: number,
  baseSize: number,
  font: Pick<PDFFont, "widthOfTextAtSize">,
) {
  if (!value || value.includes("\n")) return baseSize;
  const unitWidth = font.widthOfTextAtSize(value, 1);
  if (!unitWidth) return baseSize;
  const size = Math.min(
    14,
    baseSize * 1.65,
    cellHeight - 2,
    (cellWidth - 6) / unitWidth,
  );
  return Math.max(baseSize, Math.floor(size * 4) / 4);
}

function stroke(ball: Delivery, bowling = false) {
  const wicket = ball.dismissal && ball.dismissal !== "Retired Hurt";
  const mark =
    ball.extra === "wide"
      ? `${ballTotal(ball) > 1 ? ballTotal(ball) : ""}wd`
      : ball.extra === "noBall"
        ? `${ball.runs || ""}nb${ball.noBallExtra === "bye" ? "b" : ball.noBallExtra === "legBye" ? "lb" : ""}`
        : ball.extra === "bye"
          ? `${ball.runs}b`
          : ball.extra === "legBye"
            ? `${ball.runs}lb`
            : ball.runs
              ? String(ball.runs)
              : ".";
  if (!wicket) return mark;
  if (bowling)
    return `${mark === "." ? "" : mark}${ball.dismissal === "Run Out" ? "RO" : "W"}`;
  return (ball.dismissedId ?? ball.strikerId) === ball.strikerId
    ? `${mark === "." ? "" : mark}W`
    : mark;
}

export function buildScorebookInnings(match: Match, index: number) {
  const innings = match.innings[index];
  const stats = statsFor(match, index);
  const entries = new Map<string, number>([
    [innings.openingStrikerId, 0],
    [innings.openingNonStrikerId, 0],
  ]);
  const exits = new Map<string, number>();
  let legalBalls = 0;
  for (const ball of innings.deliveries) {
    for (const id of [ball.strikerId, ball.nonStrikerId])
      if (!entries.has(id)) entries.set(id, legalBalls);
    if (isLegal(ball)) legalBalls++;
    if (ball.dismissal)
      exits.set(ball.dismissedId ?? ball.strikerId, legalBalls);
    if (ball.incomingId && !entries.has(ball.incomingId))
      entries.set(ball.incomingId, legalBalls);
  }
  let cumulativeRuns = 0;
  let cumulativeWickets = 0;
  const overs = currentOver(innings)
    .filter((over) => over.length)
    .map((balls, position) => {
      const runs = balls.reduce((total, ball) => total + ballTotal(ball), 0);
      const wickets = balls.filter(
        (ball) => ball.dismissal && ball.dismissal !== "Retired Hurt",
      ).length;
      cumulativeRuns += runs;
      cumulativeWickets += wickets;
      return {
        number: position + 1,
        bowlerId: balls[0].bowlerId,
        marks: balls.map((ball) => stroke(ball, true)),
        strokeMarks: balls.map((ball): ScorebookMark => ({
          text: stroke(ball, true),
          red: Boolean(ball.dismissal && ball.dismissal !== "Retired Hurt"),
          green: (!ball.extra || (ball.extra === "noBall" && !ball.noBallExtra)) &&
            [4, 6].includes(ball.runs),
        })),
        runs,
        wickets,
        score: cumulativeRuns,
        totalWickets: cumulativeWickets,
      };
    });
  return {
    innings,
    stats,
    overs,
    batting: stats.batters.map((batter) => ({
      ...batter,
      inOver: entries.has(batter.playerId)
        ? oversLabel(entries.get(batter.playerId)!)
        : "",
      outOver:
        batter.dismissal && exits.has(batter.playerId)
          ? oversLabel(exits.get(batter.playerId)!)
          : "",
      marks: innings.deliveries
        .filter(
          (ball) =>
            ball.strikerId === batter.playerId &&
            ball.extra !== "wide" &&
            ball.dismissal !== "Retired Hurt",
        )
        .map((ball) => stroke(ball)),
      strokeMarks: innings.deliveries
        .filter(
          (ball) =>
            ball.strikerId === batter.playerId &&
            ball.extra !== "wide" &&
            ball.dismissal !== "Retired Hurt",
        )
        .map((ball): ScorebookMark => ({
          text: stroke(ball),
          red: Boolean(
            ball.dismissal &&
            (ball.dismissedId ?? ball.strikerId) === ball.strikerId,
          ),
          green: (!ball.extra || (ball.extra === "noBall" && !ball.noBallExtra)) &&
            [4, 6].includes(ball.runs),
        })),
    })),
    bowling: stats.bowlers.map((bowler, position) => ({
      ...bowler,
      number: position + 1,
      wides: innings.deliveries
        .filter(
          (ball) => ball.bowlerId === bowler.playerId && ball.extra === "wide",
        )
        .reduce((total, ball) => total + ballTotal(ball), 0),
      noBalls: innings.deliveries.filter(
        (ball) => ball.bowlerId === bowler.playerId && ball.extra === "noBall",
      ).length,
      overs: overs.filter((over) => over.bowlerId === bowler.playerId),
    })),
  };
}

export async function generateScoreSheet(match: Match): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  fontBytes ??= Promise.all(
    [
      "/fonts/dm-sans.ttf",
      "/fonts/libre-baskerville.ttf",
      "/fonts/patrick-hand-sc.ttf",
    ].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok)
        throw new Error(
          "Score-sheet fonts are unavailable. Open the app online once before exporting offline.",
        );
      return response.arrayBuffer();
    }),
  ).catch((error) => {
    fontBytes = undefined;
    throw error;
  });
  const fonts = await fontBytes;
  const body = await document.embedFont(fonts[0], { subset: true });
  const heading = await document.embedFont(fonts[1], { subset: true });
  const handwriting = await document.embedFont(fonts[2], {
    subset: false,
    features: { liga: false, clig: false },
  });
  document.setTitle(`${match.name} - Official match score sheet`);
  document.setAuthor("CricketScore Pro");
  document.setSubject(
    "Traditional cricket scorebook: batting strokes, bowling analysis, cumulative run tally and over-by-over record",
  );
  document.setKeywords([
    "cricket",
    "scorebook",
    "A4 landscape",
    "traditional score sheet",
  ]);
  let page: PDFPage;

  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness = 0.4,
    color = black,
  ) =>
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness,
      color,
    });
  const wrap = (
    value: string,
    available: number,
    size: number,
    font = body,
  ) => {
    const result: string[] = [];
    for (const paragraph of value.split("\n")) {
      let current = "";
      for (const character of paragraph) {
        if (
          current &&
          font.widthOfTextAtSize(current + character, size) > available
        ) {
          const lastSpace = current.lastIndexOf(" ");
          const breakAt = lastSpace > 0 ? lastSpace + 1 : current.length;
          result.push(current.slice(0, breakAt));
          current = current.slice(breakAt);
        }
        current += character;
      }
      result.push(current);
    }
    return result;
  };
  const cell = (
    value: string,
    x: number,
    top: number,
    cellWidth: number,
    cellHeight: number,
    size = 6.5,
    align: "left" | "center" = "left",
    font: PDFFont = body,
    color = black,
    marks?: ScorebookMark[],
    fitEntry = false,
  ) => {
    if (!value) return;
    if (fitEntry && !marks)
      size = fitScorebookEntrySize(value, cellWidth, cellHeight, size, font);
    let lines = wrap(value, cellWidth - 6, size, font);
    while (lines.length * (size + 1) > cellHeight - 1 && size > 2.5) {
      size -= 0.25;
      lines = wrap(value, cellWidth - 6, size, font);
    }
    const baseline = top - (cellHeight - lines.length * (size + 1)) / 2 - size;
    const flags = marks?.flatMap((mark) =>
      [...mark.text]
        .filter((character) => character !== "\n")
        .map(() => mark.green ? green : mark.red ? red : color),
    );
    let offset = 0;
    lines.forEach((value, index) => {
      let cursor =
        align === "center"
          ? x + (cellWidth - font.widthOfTextAtSize(value, size)) / 2
          : x + 3;
      const segments: { text: string; color: typeof black }[] = [];
      for (const character of value) {
        const ink = flags?.[offset++] ?? color;
        const previous = segments.at(-1);
        if (previous && previous.color === ink)
          previous.text += character;
        else segments.push({ text: character, color: ink });
      }
      for (const segment of segments) {
        page.drawText(segment.text, {
          x: cursor,
          y: baseline - index * (size + 1),
          font,
          size,
          color: segment.color,
        });
        cursor += font.widthOfTextAtSize(segment.text, size);
      }
    });
  };
  const entry = (
    value: string,
    x: number,
    top: number,
    cellWidth: number,
    cellHeight: number,
    size = 7,
    align: "left" | "center" = "left",
    color = black,
  ) =>
    cell(
      value,
      x,
      top,
      cellWidth,
      cellHeight,
      size,
      align,
      handwriting,
      color,
      undefined,
      true,
    );
  const grid = (x: number, top: number, columns: number[], rows: number[], headerColor?: typeof black) => {
    const tableWidth = columns.reduce((total, amount) => total + amount, 0);
    const tableHeight = rows.reduce((total, amount) => total + amount, 0);
    if (headerColor)
      page.drawRectangle({ x, y: top - rows[0], width: tableWidth, height: rows[0], color: headerColor });
    page.drawRectangle({
      x,
      y: top - tableHeight,
      width: tableWidth,
      height: tableHeight,
      borderWidth: 0.7,
      borderColor: black,
    });
    let cursor = x;
    columns.slice(0, -1).forEach((column) => {
      cursor += column;
      line(cursor, top, cursor, top - tableHeight);
    });
    let baseline = top;
    rows.slice(0, -1).forEach((row) => {
      baseline -= row;
      line(x, baseline, x + tableWidth, baseline);
    });
  };
  const row = (
    values: string[],
    x: number,
    top: number,
    columns: number[],
    rowHeight: number,
    size = 6.5,
    centered = false,
    style: {
      entries?: true | number[];
      redColumns?: number[];
      greenColumns?: number[];
      marks?: Record<number, ScorebookMark[]>;
      fontSizes?: Record<number, number>;
      fitEntries?: true | number[];
    } = {},
  ) => {
    let cursor = x;
    columns.forEach((column, index) => {
      cell(
        values[index] ?? "",
        cursor,
        top,
        column,
        rowHeight,
        style.fontSizes?.[index] ?? size,
        centered || (index > 0 && column < 100) ? "center" : "left",
        style.entries === true || style.entries?.includes(index)
          ? handwriting
          : body,
        style.greenColumns?.includes(index) ? green : style.redColumns?.includes(index) ? red : black,
        style.marks?.[index],
        style.fitEntries === true || Boolean(style.fitEntries?.includes(index)),
      );
      cursor += column;
    });
  };
  const allInnings = match.innings.map((_, index) =>
    buildScorebookInnings(match, index),
  );
  const bestBatter = allInnings
    .flatMap((data) => data.stats.batters)
    .filter((batter) => batter.appeared)
    .sort((first, second) => second.runs - first.runs)[0];
  const bestBowler = allInnings
    .flatMap((data) => data.stats.bowlers)
    .sort(
      (first, second) =>
        second.wickets - first.wickets || first.runs - second.runs,
    )[0];
  const boundaries = allInnings
    .flatMap((data) => data.stats.batters)
    .reduce((total, batter) => total + batter.fours + batter.sixes, 0);
  const events = match.innings.flatMap((innings) => innings.deliveries);
  const duration =
    events.length > 1
      ? Math.max(
          0,
          Math.round(
            (new Date(events.at(-1)!.timestamp).getTime() -
              new Date(events[0].timestamp).getTime()) /
              60000,
          ),
        )
      : 0;
  const leftWidth = width - margin * 2 - 173;
  const tallyX = margin + leftWidth + 8;
  const tallyWidth = 165;
  const battingColumns = [14, 104, 34, 25, leftWidth - 366, 25, 64, 70, 30];
  const endMarkerSize = Math.min(16, 16 / handwriting.heightAtSize(1));
  const endMarkerWidth = handwriting.widthOfTextAtSize(">>", endMarkerSize) + 6;
  const analysisColumns = [
    100,
    ...Array<number>(10).fill((leftWidth - 250) / 10),
    ...Array<number>(6).fill(25),
  ];
  const overLog: {
    inningsIndex: number;
    bowler: string;
    number: number;
    marks: string;
    strokeMarks: ScorebookMark[];
  }[] = [];

  allInnings.forEach((data, inningsIndex) => {
    const { innings, stats } = data;
    const batting = teamById(match, innings.battingTeamId);
    const battingLines = data.batting.map((batter) => {
      const result: ScorebookMark[][] = [];
      let current: ScorebookMark[] = [];
      let markOffset = 0;
      const strokes = currentOver(innings).flatMap((over) => {
        const count = over.filter((ball) =>
          ball.strikerId === batter.playerId && ball.extra !== "wide" && ball.dismissal !== "Retired Hurt",
        ).length;
        const group = formatScorebookMarks(batter.strokeMarks.slice(markOffset, markOffset + count));
        markOffset += count;
        return group.length && markOffset > count ? [{ text: "   ", red: false }, ...group] : group;
      });
      const ended = Boolean(batter.dismissal || (batter.appeared && innings.closed));
      for (const token of strokes) {
        if (
          current.length &&
          handwriting.widthOfTextAtSize(
            current.map((mark) => mark.text).join("") + token.text,
            6.3,
          ) >
            battingColumns[4] - 6 - (ended ? endMarkerWidth : 0)
        ) {
          result.push(current);
          current = [];
        }
        current.push(token);
      }
      if (current.length) result.push(current);
      if (ended && result.length > 1 && result.length % 2 === 0) {
        const previous = result[result.length - 2];
        const last = result[result.length - 1];
        const lineWidth = (marks: ScorebookMark[]) =>
          handwriting.widthOfTextAtSize(marks.map((mark) => mark.text).join(""), 6.3);
        while (previous.length && lineWidth(previous) > lineWidth(last) + 2) {
          const token = previous.at(-1)!;
          if (lineWidth([token, ...last]) > battingColumns[4] - 6 - endMarkerWidth) break;
          last.unshift(previous.pop()!);
        }
        if (lineWidth(previous) > lineWidth(last) + 2) result.push([]);
      }
      return result;
    });
    const analysisRows = data.bowling.flatMap((bowler) =>
      Array.from(
        { length: Math.max(1, Math.ceil(bowler.overs.length / 10)) },
        (_, block) => ({
          ...bowler,
          block,
          overs: bowler.overs.slice(block * 10, block * 10 + 10),
        }),
      ),
    );
    const sheetCount = Math.max(
      1,
      ...battingLines.map((lines) => Math.ceil(lines.length / 2)),
      Math.ceil(analysisRows.length / 8),
      Math.ceil(data.overs.length / 50),
      Math.floor(stats.runs / 400) + 1,
    );
    for (let sheet = 0; sheet < sheetCount; sheet++) {
      page = document.addPage([width, height]);
      page.drawRectangle({ x: margin, y: 569, width: width - margin * 2, height: 16, color: orange });
      cell("CRICKET SCORE SHEET", margin, 585, 240, 16, 11, "left", heading);
      entry(
        `${match.name} | ${inningsIndex === 0 ? "1st" : "2nd"} innings${sheet ? ` - continued ${sheet + 1}/${sheetCount}` : ""}`,
        margin + 245,
        585,
        width - margin * 2 - 245,
        16,
        7.5,
      );
      const metadata = [
        ["HOME CLUB", match.teams[0].name],
        ["VISITOR", match.teams[1].name],
        ["INNINGS OF", batting.name],
        ["PLAYED AT", match.venue],
        ["DATE", formatDate(match.date)],
      ];
      metadata.forEach(([label, value], position) => {
        const x = margin + (position * leftWidth) / 5;
        grid(x, 567, [leftWidth / 5 - 2], [9, 21], paleOrange);
        cell(label, x, 567, leftWidth / 5 - 2, 9, 5.7, "center");
        entry(value, x, 558, leftWidth / 5 - 2, 21, 8, "center");
      });
      entry(
        `TOSS: ${teamById(match, match.tossWinnerId).name} elected to ${match.tossDecision} | ${match.overs} overs per innings | In / out shown as overs`,
        margin,
        535,
        leftWidth,
        14,
        6.3,
      );

      const batTop = 518;
      grid(margin, batTop, battingColumns, [13, ...Array<number>(11).fill(18)], orange);
      row(
        [
          "",
          "BATSMAN",
          "IN / OUT",
          "BALLS",
          `RUNS SCORED${sheet ? " - CONTINUED" : ""}`,
          "4 / 6",
          "HOW OUT",
          "BOWLER",
          "RUNS",
        ],
        margin,
        batTop,
        battingColumns,
        13,
        5.8,
        true,
      );
      data.batting.forEach((batter, position) => {
        const top = batTop - 13 - position * 18;
        let how = batter.appeared ? "NOT OUT" : "did not bat";
        if (batter.dismissal === "Caught")
          how = `c ${playerName(match, batter.fielderId)}`;
        else if (batter.dismissal === "Stumped")
          how = `st ${playerName(match, batter.fielderId)}`;
        else if (batter.dismissal === "Run Out")
          how = `run out (${playerName(match, batter.fielderId)})`;
        else if (batter.dismissal) how = batter.dismissal.toLowerCase();
        const creditedWicket =
          batter.dismissal &&
          !["Run Out", "Retired Hurt"].includes(batter.dismissal);
        row(
          [
            String(position + 1),
            playerLabel(match, batter.playerId),
            batter.appeared ? `${batter.inOver}\n${batter.outOver || "-"}` : "",
            batter.appeared ? String(batter.balls) : "",
            "",
            `4: ${batter.fours}\n6: ${batter.sixes}`,
            how,
            creditedWicket ? playerName(match, batter.bowlerId) : "",
            batter.appeared
              ? `${batter.runs}${!batter.dismissal ? "*" : ""}`
              : "",
          ],
          margin,
          top,
          battingColumns,
          18,
          7,
          false,
          {
            entries: true,
            greenColumns: [5],
            fontSizes: { 1: 8 },
            fitEntries: [0, 1, 3, 6, 7, 8],
          },
        );
        const runsX =
          margin +
          battingColumns
            .slice(0, 4)
            .reduce((total, amount) => total + amount, 0);
        const marks = battingLines[position]
          .slice(sheet * 2, sheet * 2 + 2)
          .flatMap((tokens, index) =>
            index ? [{ text: "\n", red: false }, ...tokens] : tokens,
          );
        cell(
          marks.map((mark) => mark.text).join(""),
          runsX,
          top,
          battingColumns[4],
          18,
          6.3,
          "left",
          handwriting,
          black,
          marks,
        );
        if (
          (batter.dismissal || (batter.appeared && innings.closed)) &&
          sheet === Math.max(0, Math.ceil(battingLines[position].length / 2) - 1)
        ) {
          const lastLine = battingLines[position].at(-1) ?? [];
          page.drawText(">>", {
            x: runsX + 5 + handwriting.widthOfTextAtSize(lastLine.map((mark) => mark.text).join(""), 6.3),
            y: top - (18 + handwriting.heightAtSize(endMarkerSize)) / 2 + handwriting.heightAtSize(endMarkerSize) - handwriting.heightAtSize(endMarkerSize, { descender: false }),
            font: handwriting,
            size: endMarkerSize,
            color: black,
          });
        }
      });

      const fowWidth = leftWidth * 0.52;
      const extrasWidth = 145;
      const totalsWidth = leftWidth - fowWidth - extrasWidth;
      const fowColumns = [42, ...Array<number>(10).fill((fowWidth - 42) / 10)];
      grid(margin, 307, fowColumns, [12, 12, 12], paleOrange);
      row(
        [
          "WICKET",
          ...Array.from({ length: 10 }, (_, position) => String(position + 1)),
        ],
        margin,
        307,
        fowColumns,
        12,
        5.6,
        true,
      );
      row(
        [
          "SCORE",
          ...Array.from({ length: 10 }, (_, position) =>
            stats.fallOfWickets[position]
              ? String(stats.fallOfWickets[position].score)
              : "",
          ),
        ],
        margin,
        295,
        fowColumns,
        12,
        6,
        true,
        {
          entries: Array.from({ length: 10 }, (_, index) => index + 1),
          redColumns: Array.from({ length: 10 }, (_, index) => index + 1),
          fitEntries: Array.from({ length: 10 }, (_, index) => index + 1),
        },
      );
      row(
        [
          "BATSMAN",
          ...Array.from({ length: 10 }, (_, position) =>
            stats.fallOfWickets[position]
              ? String(
                  stats.batters.findIndex(
                    (batter) =>
                      batter.playerId ===
                      stats.fallOfWickets[position].playerId,
                  ) + 1,
                )
              : "",
          ),
        ],
        margin,
        283,
        fowColumns,
        12,
        5.6,
        true,
        {
          entries: Array.from({ length: 10 }, (_, index) => index + 1),
          fitEntries: Array.from({ length: 10 }, (_, index) => index + 1),
        },
      );
      const extrasX = margin + fowWidth;
      grid(
        extrasX,
        307,
        [extrasWidth / 2, extrasWidth / 2],
        Array<number>(4).fill(9),
      );
      [
        ["Wide", stats.extras.wide],
        ["No ball", stats.extras.noBall],
        ["Bye", stats.extras.bye],
        ["Leg bye", stats.extras.legBye],
      ].forEach(([label, value], position) =>
        row(
          [String(label), String(value)],
          extrasX,
          307 - position * 9,
          [extrasWidth / 2, extrasWidth / 2],
          9,
          5.2,
          false,
          { entries: [1], fitEntries: [1] },
        ),
      );
      const totalsX = extrasX + extrasWidth;
      grid(
        totalsX,
        307,
        [totalsWidth * 0.55, totalsWidth * 0.45],
        [12, 12, 12],
      );
      [
        [
          "BAT RUNS",
          String(
            stats.batters.reduce((total, batter) => total + batter.runs, 0),
          ),
        ],
        [
          "EXTRAS",
          String(
            Object.values(stats.extras).reduce(
              (total, amount) => total + amount,
              0,
            ),
          ),
        ],
        [
          "TOTAL",
          `${stats.runs} / ${stats.wickets}${innings.declared ? " dec" : ""}`,
        ],
      ].forEach((values, position) =>
        row(
          values,
          totalsX,
          307 - position * 12,
          [totalsWidth * 0.55, totalsWidth * 0.45],
          12,
          6,
          false,
          { entries: [1], fitEntries: [1] },
        ),
      );
      const totalCenterX = totalsX + totalsWidth * 0.775;
      page.drawEllipse({
        x: totalCenterX,
        y: 277,
        xScale: totalsWidth * 0.21,
        yScale: 5,
        borderColor: red,
        borderWidth: 0.8,
      });
      page.drawEllipse({
        x: totalCenterX + 0.5,
        y: 277.3,
        xScale: totalsWidth * 0.20,
        yScale: 4.7,
        borderColor: red,
        borderWidth: 0.35,
      });

      grid(margin, 263, analysisColumns, [14, ...Array<number>(8).fill(16)], orange);
      row(
        [
          "BOWLER / OVER ANALYSIS",
          ...Array.from({ length: 10 }, (_, position) => String(position + 1)),
          "WD",
          "NB",
          "O",
          "M",
          "R",
          "W",
        ],
        margin,
        263,
        analysisColumns,
        14,
        5.7,
        true,
      );
      analysisRows
        .slice(sheet * 8, sheet * 8 + 8)
        .forEach((bowler, position) => {
          const top = 249 - position * 16;
          const marks = bowler.overs.map((over) => {
            const formatted = formatScorebookMarks(over.strokeMarks);
            const value = formatted.map((mark) => mark.text).join("");
            if (
              wrap(value, analysisColumns[1] - 6, 5, handwriting).length > 2
            ) {
              overLog.push({
                inningsIndex,
                bowler: playerLabel(match, bowler.playerId),
                number: over.number,
                marks: value,
                strokeMarks: formatted,
              });
              return {
                value: `ov ${over.number}: log\n${over.runs}`,
                marks: [],
              };
            }
            return {
              value: `${value}\n${over.runs}`,
              marks: [
                ...formatted,
                { text: `\n${over.runs}`, red: false },
              ],
            };
          });
          row(
            [
              `${bowler.number} ${playerLabel(match, bowler.playerId)}${bowler.block ? ` (overs ${bowler.block * 10 + 1}-${bowler.block * 10 + bowler.overs.length})` : ""}`,
              ...Array.from(
                { length: 10 },
                (_, over) => marks[over]?.value ?? "",
              ),
              String(bowler.wides),
              String(bowler.noBalls),
              oversLabel(bowler.balls),
              String(bowler.maidens),
              String(bowler.runs),
              String(bowler.wickets),
            ],
            margin,
            top,
            analysisColumns,
            16,
            5.4,
            false,
            {
              entries: true,
              fontSizes: { 0: 7 },
              fitEntries: [0, 11, 12, 13, 14, 15, 16],
              redColumns: bowler.wickets ? [16] : [],
              marks: Object.fromEntries(
                marks.map((over, index) => [index + 1, over.marks]),
              ),
            },
          );
        });

      const tallyColumns = [
        26,
        ...Array<number>(9).fill((tallyWidth - 26) / 9),
      ];
      grid(tallyX, 567, [tallyWidth], [12], orange);
      cell(
        `CUMULATIVE RUN TALLY${sheet ? ` ${sheet * 400}+` : ""}`,
        tallyX,
        567,
        tallyWidth,
        12,
        6.4,
        "center",
      );
      grid(tallyX, 555, tallyColumns, Array<number>(40).fill(8));
      const tallyInk = innings.deliveries.flatMap((ball) => {
        if (ball.dismissal === "Retired Hurt") return [];
        const batRuns = !ball.extra || (ball.extra === "noBall" && !ball.noBallExtra) ? ball.runs : 0;
        const extras = ballTotal(ball) - batRuns;
        return [
          ...Array<typeof black>(extras).fill(black),
          ...Array<typeof black>(batRuns).fill([4, 6].includes(batRuns) ? green : blue),
        ];
      });
      for (let tallyRow = 0; tallyRow < 40; tallyRow++) {
        let x = tallyX;
        tallyColumns.forEach((column, digit) => {
          const value = sheet * 400 + tallyRow * 10 + digit;
          const top = 555 - tallyRow * 8;
          cell(
            value === 0 ? "" : digit === 0 ? String(value) : String(digit),
            x,
            top,
            column,
            8,
            5.8,
            "center",
          );
          if (value > 0 && value <= stats.runs)
            line(x + 2, top - 7, x + column - 2, top - 1, 0.5, tallyInk[value - 1]);
          x += column;
        });
      }
      grid(tallyX, 235, [tallyWidth], [20, 42, 16, 16, 16]);
      entry(
        `SCORE ${stats.runs} FOR ${stats.wickets} (${oversLabel(stats.balls)} OV)`,
        tallyX,
        235,
        tallyWidth,
        20,
        8,
        "center",
      );
      entry(
        `RESULT\n${matchResult(match)}`,
        tallyX,
        215,
        tallyWidth,
        42,
        7,
        "center",
        blue,
      );
      cell(
        "SCORER: __________________________",
        tallyX,
        173,
        tallyWidth,
        16,
        6,
      );
      entry(
        `CAPTAIN: ${batting.captainId ? playerName(match, batting.captainId) : "_________________________"}`,
        tallyX,
        157,
        tallyWidth,
        16,
        6,
      );
      cell(
        "UMPIRE: ___________________________",
        tallyX,
        141,
        tallyWidth,
        16,
        6,
      );

      const progressColumns = [
        42,
        ...Array<number>(50).fill((width - margin * 2 - 42) / 50),
      ];
      grid(margin, 112, progressColumns, Array<number>(6).fill(9), paleOrange);
      const progress = Array.from(
        { length: 50 },
        (_, position) => data.overs[sheet * 50 + position],
      );
      const progressRows = [
        [
          "OVER",
          ...progress.map((_, position) =>
            sheet * 50 + position < match.overs
              ? String(sheet * 50 + position + 1)
              : "",
          ),
        ],
        ["SCORE", ...progress.map((over) => (over ? String(over.score) : ""))],
        [
          "WICKETS",
          ...progress.map((over) => (over ? String(over.totalWickets) : "")),
        ],
        [
          "BOWLER",
          ...progress.map((over) =>
            over
              ? String(
                  data.bowling.find(
                    (bowler) => bowler.playerId === over.bowlerId,
                  )?.number ?? "",
                )
              : "",
          ),
        ],
        [
          "RUNS / OV",
          ...progress.map((over) => (over ? String(over.runs) : "")),
        ],
        [
          "WKTS / OV",
          ...progress.map((over) => (over ? String(over.wickets) : "")),
        ],
      ];
      progressRows.forEach((values, position) =>
        row(
          values,
          margin,
          112 - position * 9,
          progressColumns,
          9,
          5.2,
          true,
          position
            ? {
                entries: Array.from({ length: 50 }, (_, index) => index + 1),
                fitEntries: Array.from({ length: 50 }, (_, index) => index + 1),
                redColumns:
                  position === 2 || position === 5
                    ? Array.from(
                        { length: 50 },
                        (_, index) => index + 1,
                      ).filter((index) => Number(values[index]) > 0)
                    : [],
              }
            : {},
        ),
      );
      entry(
        `RESULT: ${matchResult(match)}`,
        margin,
        54,
        width - margin * 2,
        12,
        7,
        "left",
        blue,
      );
      entry(
        `Highest scorer: ${bestBatter ? `${playerName(match, bestBatter.playerId)} ${bestBatter.runs} (${bestBatter.balls})` : "-"} | Best bowler: ${bestBowler ? `${playerName(match, bestBowler.playerId)} ${bestBowler.wickets}/${bestBowler.runs}` : "-"} | Boundaries: ${boundaries} | Recorded duration: ${duration} min`,
        margin,
        42,
        width - margin * 2,
        11,
        6,
      );
    }
  });

  if (overLog.length) {
    let top = 0;
    for (const entry of overLog) {
      const lines = wrap(entry.marks, width - margin * 2 - 180, 7, handwriting);
      const rowHeight = Math.max(25, lines.length * 8 + 8);
      if (!top || top - rowHeight < 45) {
        page = document.addPage([width, height]);
        page.drawRectangle({ x: margin, y: 555, width: width - margin * 2, height: 20, color: orange });
        cell(
          "CRICKET SCORE SHEET - BOWLING RECORD CONTINUED",
          margin,
          575,
          width - margin * 2,
          20,
          10,
          "left",
          heading,
        );
        cell(
          `${match.name} | ${formatDate(match.date)} | ${match.venue}`,
          margin,
          551,
          width - margin * 2,
          16,
          8,
          "left",
          handwriting,
        );
        top = 525;
        grid(margin, top, [35, 115, 30, width - margin * 2 - 180], [16], orange);
        row(
          ["INNINGS", "BOWLER", "OVER", "DELIVERIES"],
          margin,
          top,
          [35, 115, 30, width - margin * 2 - 180],
          16,
          6.5,
          true,
        );
        top -= 16;
      }
      grid(margin, top, [35, 115, 30, width - margin * 2 - 180], [rowHeight]);
      row(
        [
          String(entry.inningsIndex + 1),
          entry.bowler,
          String(entry.number),
          entry.marks,
        ],
        margin,
        top,
        [35, 115, 30, width - margin * 2 - 180],
        rowHeight,
        7,
        false,
        {
          entries: true,
          fontSizes: { 1: 8 },
          fitEntries: [0, 1, 2],
          marks: { 3: entry.strokeMarks },
        },
      );
      top -= rowHeight;
    }
  }

  const insights = match.innings.map((innings) => ({
    team: teamById(match, innings.battingTeamId),
    ...inningsInsights(innings),
  }));
  for (const data of insights) {
    for (let offset = 0; offset < data.partnerships.length; offset += 24) {
      page = document.addPage([width, height]);
      page.drawRectangle({ x: margin, y: 565, width: width - margin * 2, height: 20, color: orange });
      cell("MATCH INSIGHTS - PARTNERSHIPS", margin, 585, width - margin * 2, 20, 10, "left", heading);
      cell(`${match.name} | ${data.team.name}${offset ? " - continued" : ""}`, margin, 558, width - margin * 2, 18, 8, "left", body);
      const columns = [width - margin * 2 - 285, 55, 55, 45, 45, 85];
      grid(margin, 535, columns, [16, ...Array<number>(Math.min(24, data.partnerships.length - offset)).fill(19)], orange);
      row(["BATTERS", "START", "END", "RUNS", "BALLS", "STATUS"], margin, 535, columns, 16, 6.5, true);
      data.partnerships.slice(offset, offset + 24).forEach((partnership, index) => {
        row([
          partnership.players.map((id) => playerName(match, id)).join(" & "),
          `${partnership.startScore}/${partnership.startWickets}`,
          `${partnership.endScore}/${partnership.endWickets}`,
          String(partnership.runs), String(partnership.balls), partnership.ended ? "Ended" : "Unbroken",
        ], margin, 519 - index * 19, columns, 19, 7, false, { entries: true, fitEntries: true });
      });
    }
  }

  page = document.addPage([width, height]);
  page.drawRectangle({ x: margin, y: 565, width: width - margin * 2, height: 20, color: orange });
  cell("MATCH INSIGHTS - OVER-BY-OVER CHARTS", margin, 585, width - margin * 2, 20, 10, "left", heading);
  const chartColors = [green, rgb(0.75, 0.34, 0.08)];
  insights.forEach((data, index) => {
    const legendX = margin + index * 250;
    page.drawRectangle({ x: legendX + 3, y: 551, width: 7, height: 7, color: chartColors[index] });
    cell(data.team.name, legendX + 12, 562, 225, 16, 7);
  });
  page.drawCircle({ x: width - margin - 72, y: 554, size: 3, color: red });
  cell("Wicket", width - margin - 66, 562, 66, 16, 7);

  const maxOvers = Math.max(1, ...insights.map((data) => data.overs.length));
  const chartX = margin + 35;
  const chartWidth = width - margin * 2 - 48;
  const axisX = (over: number) => chartX + chartWidth * over / maxOvers;
  const chartTypes = ["WORM", "RUN RATE", "MANHATTAN"] as const;
  chartTypes.forEach((kind, chartIndex) => {
    const top = 541 - chartIndex * 160;
    const chartTop = top - 23;
    const bottom = top - 129;
    const chartHeight = chartTop - bottom;
    const value = (over: (typeof insights)[number]["overs"][number]) =>
      kind === "WORM" ? over.score : kind === "RUN RATE" ? over.rate : over.runs;
    const maximum = Math.max(1, ...insights.flatMap((data) => data.overs.map(value)));
    const axisY = (amount: number) => bottom + chartHeight * amount / maximum;
    cell(kind, margin, top, 180, 15, 8, "left", body);
    for (const fraction of [0, 0.5, 1]) {
      const y = axisY(maximum * fraction);
      line(chartX, y, chartX + chartWidth, y, 0.3, rgb(0.8, 0.8, 0.8));
      cell((maximum * fraction).toFixed(kind === "RUN RATE" ? 1 : 0), margin, y + 6, 32, 12, 6, "center");
    }
    const interval = Math.max(1, Math.ceil(maxOvers / 15));
    for (let over = interval; over <= maxOvers; over += interval)
      cell(String(over), axisX(over) - 10, bottom - 2, 20, 12, 5.5, "center");
    insights.forEach((data, teamIndex) => {
      const ink = chartColors[teamIndex];
      if (kind === "MANHATTAN") {
        const barWidth = Math.min(7, chartWidth / maxOvers / (insights.length + 1));
        data.overs.forEach((over, index) => {
          const x = axisX(index + 0.5) + (teamIndex - insights.length / 2) * barWidth;
          const barHeight = axisY(over.runs) - bottom;
          if (barHeight > 0) page.drawRectangle({ x, y: bottom, width: Math.max(1, barWidth - 0.5), height: barHeight, color: ink });
          const wickets = data.wickets.filter((wicket) => wicket.overIndex === index);
          if (wickets.length)
            cell(wickets.length > 1 ? `W${wickets.length}` : "W", x - 5, Math.min(chartTop + 12, bottom + barHeight + 12), barWidth + 10, 10, 5, "center", body, red);
        });
      } else {
        const points = kind === "WORM" ? data.worm.map((ball) => ({ x: ball.balls / 6, y: ball.score })) : data.overs.map((over) => ({ x: over.balls / 6, y: over.rate }));
        let previous = { x: 0, y: 0 };
        for (const point of points) {
          line(axisX(previous.x), axisY(previous.y), axisX(point.x), axisY(point.y), 1.1, ink);
          previous = point;
        }
        if (kind === "WORM")
          for (const wicket of data.wickets)
            page.drawCircle({ x: axisX(wicket.balls / 6), y: axisY(wicket.score), size: 3, color: red, borderColor: rgb(1, 1, 1), borderWidth: 0.5 });
      }
    });
    if (!insights.some((data) => data.overs.length))
      cell("No deliveries recorded", chartX, chartTop, chartWidth, chartHeight, 8, "center");
  });

  const pages = document.getPages();
  pages.forEach((item, index) => {
    page = item;
    line(margin, 26, width - margin, 26);
    cell(
      "CricketScore Pro | Independent club match record | . dot ball; : two dots; wd wide; nb no ball; b bye; lb leg bye; W wicket; RO run out; * not out",
      margin,
      23,
      width - margin * 2 - 65,
      12,
      5.5,
    );
    cell(
      `${index + 1} / ${pages.length}`,
      width - margin - 60,
      23,
      60,
      12,
      6,
      "center",
    );
  });
  return document.save();
}
