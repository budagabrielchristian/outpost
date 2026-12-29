"use client";

import { createElement } from "react";
import { CLASS_META, type ReviewSummary } from "@/lib/engine/review";
import { formatScore } from "@/lib/engine/engine";
import { getBoardTheme } from "@/lib/board-themes";
import type { PlayedMove } from "@/lib/chess/useGame";

type ExportInput = {
  white: string;
  black: string;
  result: string;
  date?: string;
  startFen: string;
  moves: PlayedMove[];
  startMoveNumber: number;
  startsWithBlack: boolean;
  review: ReviewSummary;
  coachMarkdown?: string | null;
  player?: "w" | "b";
  boardTheme: string;
};

const FILES = "abcdefgh";

/** Draws a position to a PNG (for Word diagrams). */
async function boardPng(fen: string, flipped: boolean, themeId: string, highlight?: [string, string]): Promise<Uint8Array> {
  const [{ renderToStaticMarkup }, { defaultPieces }] = await Promise.all([import("react-dom/server"), import("react-chessboard")]);
  const theme = getBoardTheme(themeId);
  const size = 480;
  const sq = size / 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rows = fen.split(" ")[0].split("/");

  const cache = new Map<string, HTMLImageElement>();
  async function pieceImage(code: string) {
    if (cache.has(code)) return cache.get(code)!;
    const render = (defaultPieces as Record<string, () => React.ReactElement>)[code];
    let svg = renderToStaticMarkup(createElement(render));
    if (!svg.includes("xmlns=")) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    cache.set(code, img);
    return img;
  }

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const x = (flipped ? 7 - f : f) * sq;
      const y = (flipped ? 7 - r : r) * sq;
      const light = (f + r) % 2 === 0;
      ctx.fillStyle = light ? theme.light : theme.dark;
      ctx.fillRect(x, y, sq, sq);
      const name = `${FILES[f]}${8 - r}`;
      if (highlight && (highlight[0] === name || highlight[1] === name)) {
        ctx.fillStyle = "rgba(255,178,56,0.45)";
        ctx.fillRect(x, y, sq, sq);
      }
    }
  }
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) {
        f += Number(ch);
        continue;
      }
      const code = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
      const img = await pieceImage(code);
      const x = (flipped ? 7 - f : f) * sq;
      const y = (flipped ? 7 - r : r) * sq;
      ctx.drawImage(img, x, y, sq, sq);
      f++;
    }
  }
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportReviewDocx(input: ExportInput) {
  const docx = await import("docx");
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle } = docx;
  const { review, moves } = input;
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  const accent = "E8900C";
  const pct = (v: number | null) => (v === null ? "too few moves" : `${v}%`);

  children.push(
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: `${input.white} vs ${input.black}` })] }),
    new Paragraph({
      children: [
        new TextRun({ text: `Result ${input.result}`, bold: true }),
        new TextRun({ text: input.date && !input.date.includes("?") ? `  ·  ${input.date}` : "" }),
        new TextRun({ text: review.opening ? `  ·  ${review.opening.eco} ${review.opening.name}` : "" }),
      ],
    }),
    new Paragraph({
      spacing: { after: 240 },
      children: [
        new TextRun({ text: `Accuracy: White ${pct(review.accuracy.w)}  ·  Black ${pct(review.accuracy.b)}`, color: accent, bold: true }),
      ],
    }),
  );

  // Coach notes
  if (input.coachMarkdown) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Coach notes")] }));
    for (const raw of input.coachMarkdown.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const h = /^#{1,4}\s+(.*)$/.exec(line);
      const b = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
      const text = (h ?? b)?.[1] ?? line;
      const runs = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((t) =>
        t.startsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true }) : new TextRun(t.replace(/\*/g, "")),
      );
      children.push(
        h
          ? new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs })
          : b
            ? new Paragraph({ bullet: { level: 0 }, children: runs })
            : new Paragraph({ children: runs, spacing: { after: 120 } }),
      );
    }
  }

  // Key moments: biggest swings with diagrams
  const moments = review.classes
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c === "blunder" || c === "mistake" || c === "miss" || c === "brilliant")
    .slice(0, 6);
  if (moments.length) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Key moments")] }));
    for (const { c, i } of moments) {
      const m = moves[i];
      const before = i === 0 ? input.startFen : moves[i - 1].fen;
      const moveNo = input.startMoveNumber + Math.floor((i + (input.startsWithBlack ? 1 : 0)) / 2);
      const label = `${moveNo}${m.color === "w" ? "." : "..."} ${m.san}`;
      const png = await boardPng(before, input.player === "b", input.boardTheme, i > 0 ? [moves[i - 1].from, moves[i - 1].to] : undefined);
      children.push(
        new Paragraph({
          spacing: { before: 200 },
          children: [
            new TextRun({ text: label + "  ", bold: true }),
            new TextRun({ text: CLASS_META[c].label, bold: true, color: CLASS_META[c].color.replace("#", "") }),
          ],
        }),
        new Paragraph({
          children: [
            new TextRun(
              `Position before the move. Evaluation went from ${formatScore(review.evals[i])} to ${formatScore(review.evals[i + 1])}.` +
                (review.bestSan[i] && review.bestSan[i] !== m.san ? ` Best was ${review.bestSan[i]}.` : ""),
            ),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new ImageRun({ type: "png", data: png, transformation: { width: 260, height: 260 } })],
        }),
      );
    }
  }

  // Full move list
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Moves")] }));
  const rows: InstanceType<typeof TableRow>[] = [];
  const cells = input.startsWithBlack ? [null, ...moves.map((_, i) => i)] : moves.map((_, i) => i);
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const borders = { top: none, bottom: none, left: none, right: none };
  const cell = (idx: number | null) =>
    new TableCell({
      borders,
      width: { size: 45, type: WidthType.PERCENTAGE },
      children: [
        new Paragraph({
          children:
            idx === null
              ? [new TextRun("…")]
              : [
                  new TextRun({ text: moves[idx].san + " " }),
                  new TextRun({ text: CLASS_META[review.classes[idx]].symbol, color: CLASS_META[review.classes[idx]].color.replace("#", ""), bold: true }),
                ],
        }),
      ],
    });
  for (let i = 0; i < cells.length; i += 2) {
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            borders,
            width: { size: 10, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: `${input.startMoveNumber + i / 2}.`, color: "888888" })] })],
          }),
          cell(cells[i]),
          i + 1 < cells.length ? cell(cells[i + 1]) : new TableCell({ borders, children: [new Paragraph("")] }),
        ],
      }),
    );
  }
  children.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));

  const doc = new Document({
    creator: "Boardside",
    title: `${input.white} vs ${input.black}`,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safe = (s: string) => s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_");
  a.href = url;
  const date = input.date && !input.date.includes("?") ? `_${input.date.replace(/\./g, "-")}` : "";
  a.download = `Review_${safe(input.white)}_vs_${safe(input.black)}${date}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
