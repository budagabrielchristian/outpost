/** Ready-made profile pictures: a piece on a colour, stored in avatar_url as "preset:wK:amber". */
export const AVATAR_PIECES = ["K", "Q", "R", "B", "N", "P"] as const;
export const PIECE_NAMES: Record<(typeof AVATAR_PIECES)[number], string> = { K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight", P: "Pawn" };
export const AVATAR_COLORS = [
  { id: "amber", name: "Amber", hex: "#F2A33A" },
  { id: "brick", name: "Brick", hex: "#B5483A" },
  { id: "rose", name: "Rose", hex: "#C9708A" },
  { id: "plum", name: "Plum", hex: "#74508C" },
  { id: "sea", name: "Sea", hex: "#3B6EA5" },
  { id: "teal", name: "Teal", hex: "#2F8580" },
  { id: "forest", name: "Forest", hex: "#4C7A45" },
  { id: "stone", name: "Stone", hex: "#8A857A" },
] as const;

export type Preset = { code: `${"w" | "b"}${(typeof AVATAR_PIECES)[number]}`; hex: string; color: string };

export const presetUrl = (code: Preset["code"], color: string) => `preset:${code}:${color}`;

export function parsePreset(src: string | null | undefined): Preset | null {
  const m = /^preset:([wb][KQRBNP]):([a-z]+)$/.exec(src ?? "");
  const color = m && AVATAR_COLORS.find((c) => c.id === m[2]);
  return m && color ? { code: m[1] as Preset["code"], color: color.id, hex: color.hex } : null;
}
