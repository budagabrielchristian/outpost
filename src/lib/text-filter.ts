/**
 * Catches swear words and slurs in what people write to or show each other, in English and Romanian.
 * Whole words only, so names and ordinary words that merely contain one are left alone.
 */
const WORDS = [
  // English
  "fuck\\w*", "motherfuck\\w*", "shit(?:ty|s|head)?", "bullshit", "bitch(?:es|y)?", "cunts?", "dick(?:head|s)", "assholes?", "bastards?", "whores?", "sluts?", "wank(?:er|ers)?",
  "nigg(?:a|er)s?", "fagg?(?:ot)?s?", "retard(?:ed|s)?", "kys", "porn\\w*",
  // Romanian
  "pul(?:a|ii|e|i|ica)", "pizd\\w*", "mui(?:e|st|sti|sta)", "fut(?:e|ut|uta|uti|ui|u-ti|ai)?", "futu(?:t|ti|ta|te|i)", "curv(?:a|e|ele|elor)", "coai(?:e|ele)", "cacat\\w*", "bulangi\\w*", "poponar\\w*", "labagi\\w*", "tarf(?:a|e)", "jegos\\w*", "dracu(?:lui)?",
];
const BAD = new RegExp(`^(?:${WORDS.join("|")})$`);
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

/** Lower case, no accents, digits read as letters, stretched letters shortened ("fuuuck"). */
function plain(word: string) {
  const s = word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => LEET[c]);
  return s.replace(/[^a-z]/g, "");
}

function isBad(word: string) {
  if (!/\p{L}/u.test(word)) return false;
  // "f*ck": a star stands for any one letter.
  if (/\p{L}\*+\p{L}/u.test(word)) {
    const shape = new RegExp(`^${word.split("*").map(plain).join("[a-z]")}$`);
    if (["fuck", "shit", "cunt", "bitch", "pula", "pizda", "muie", "curva"].some((w) => shape.test(w))) return true;
  }
  const p = plain(word);
  return BAD.test(p) || BAD.test(p.replace(/(.)\1+/g, "$1")) || BAD.test(plain(word.replace(/[!@$]+$/, "")));
}

const TOKEN = /[\p{L}\p{M}\d@$!*'-]+/gu;

/** The same text with each bad word starred out. */
export const maskWords = (text: string) => text.replace(TOKEN, (w) => (isBad(w) ? "*".repeat(w.length) : w));

/** For names and public pages, which are refused instead of starred out. Usernames are split at _ and digits too. */
export const hasBadWords = (text: string) => (text.match(TOKEN) ?? []).some((w) => isBad(w) || w.split(/[\d-]+/).some(isBad));

export const BAD_WORDS_ERROR = "Leave out the swear words. Other people can see this.";
