/** Bot characters (plain data, safe to import on the server). */

export type BotStyle = "balanced" | "aggressive" | "solid" | "tricky" | "positional";

export type Bot = {
  id: string;
  name: string;
  rating: number;
  style: BotStyle;
  tagline: string;
  hue: number; // avatar color
  greeting: string;
  onWin: string;
  onLoss: string;
};

export const BOTS: Bot[] = [
  {
    id: "pip",
    name: "Pip",
    rating: 400,
    style: "balanced",
    tagline: "Just learned how the knight moves.",
    hue: 140,
    greeting: "Hi! I think the horse goes in an L? Let's play!",
    onWin: "Wait, did I win? Wow!",
    onLoss: "That was fun! Again?",
  },
  {
    id: "rosa",
    name: "Rosa",
    rating: 700,
    style: "aggressive",
    tagline: "Brings the queen out early. Every time.",
    hue: 340,
    greeting: "My queen is coming for you. Fair warning.",
    onWin: "Told you about the queen.",
    onLoss: "Okay, maybe the queen came out a bit early.",
  },
  {
    id: "marco",
    name: "Marco",
    rating: 1000,
    style: "tricky",
    tagline: "Sets traps and hopes you fall in.",
    hue: 25,
    greeting: "Watch your step. Some squares are not what they seem.",
    onWin: "Ha! Right into the trap.",
    onLoss: "You saw through all of them. Respect.",
  },
  {
    id: "ines",
    name: "Inês",
    rating: 1300,
    style: "solid",
    tagline: "Develops, castles, and waits for your mistake.",
    hue: 200,
    greeting: "Let's keep it clean. Good luck.",
    onWin: "Patience pays.",
    onLoss: "Well played. You earned that one.",
  },
  {
    id: "theo",
    name: "Theo",
    rating: 1600,
    style: "aggressive",
    tagline: "Loves gambits and open kings.",
    hue: 5,
    greeting: "Pawns are just a down payment on an attack.",
    onWin: "The attack crashes through!",
    onLoss: "You defended like a wall. Nice.",
  },
  {
    id: "vera",
    name: "Vera",
    rating: 1900,
    style: "positional",
    tagline: "Squeezes slowly. Good pieces, better squares.",
    hue: 265,
    greeting: "Every square matters. Shall we?",
    onWin: "Small advantages add up.",
    onLoss: "Excellent technique. I'm impressed.",
  },
  {
    id: "kasimir",
    name: "Kasimir",
    rating: 2200,
    style: "tricky",
    tagline: "Club champion. Calculates further than you'd like.",
    hue: 45,
    greeting: "I've seen this position before. Probably.",
    onWin: "Calculation wins games.",
    onLoss: "A worthy win. Well done.",
  },
  {
    id: "yuki",
    name: "Yuki",
    rating: 2500,
    style: "balanced",
    tagline: "International master. Rarely misses a tactic.",
    hue: 175,
    greeting: "Show me your best chess.",
    onWin: "Good game. Review it, there's a lot to learn.",
    onLoss: "That was a master-level win. Seriously.",
  },
  {
    id: "oracle",
    name: "The Oracle",
    rating: 3000,
    style: "balanced",
    tagline: "Full engine strength. Good luck.",
    hue: 30,
    greeting: "I have already seen the end of this game.",
    onWin: "As foreseen.",
    onLoss: "…this was not foreseen.",
  },
];

export function getBot(id: string) {
  return BOTS.find((b) => b.id === id) ?? BOTS[0];
}
