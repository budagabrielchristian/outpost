export type BoardTheme = {
  id: string;
  name: string;
  light: string;
  dark: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  { id: "ember", name: "Ember", light: "#ece1cd", dark: "#b08a64" },
  { id: "stone", name: "Stone", light: "#e3e1dc", dark: "#8f8b84" },
  { id: "slate", name: "Slate", light: "#dfe3e6", dark: "#7f95a3" },
  { id: "olive", name: "Olive", light: "#e8e8d2", dark: "#8a9a5b" },
  { id: "graphite", name: "Graphite", light: "#a7a7ad", dark: "#5e5e66" },
];

export function getBoardTheme(id: string): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}
