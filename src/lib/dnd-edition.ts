/**
 * Which Dungeons & Dragons a title or set of tags is talking about.
 */
export interface Game { id: string; name: string; edition: string; publisher: string }

const game = (id: string, edition: string): Game =>
  ({ id, name: 'Dungeons & Dragons', edition, publisher: 'Wizards of the Coast' });

export const FIFTH = game('dnd-5e', '5th Edition (2014)');

/** "DnD5e" is "DnD 5e". */
const spaced = (text: string) => text.replace(/\b(dnd|d&d)(?=\d)/gi, '$1 ');

/** Bare "dnd" is not enough; with an edition number it is. */
const DND = /d&d|dungeons\s*(?:&|and)?\s*dragons|\bdnd [0-5](?!\d)|(?<![\w.])5(?:\.5)? ?e\b/i;

/** Editions before the fourth, none of which is imported automatically. */
const OLDER =
  /\bo?ad&d\b|\badvanced dungeons|(?<![\w.])[0-3](?:\.5)?e\b|(?<![\w.])3\.5 ?ed|(?:d&d|dnd|dragons) 3\.5\b|\b(?:1st|2nd|3rd)[ -]?ed/i;
const FOURTH = /(?<![\w.])4 ?e\b|\b4(?:th)?[ -]?ed(?:ition|\.)?(?![a-z])/i;
const REVISED =
  /(?<![\d.])5\.5 ?(?:e\b|ed)|(?:d&d|dnd|dragons) 5\.5\b|\b5e 2024\b|\b2024 (?:rules|edition|5e)\b/i;
/** The rules of 2024, or only the year it was played. */
const YEAR = /(?:d&d|dnd|dragons) 2024\b/i;
const FIFTH_NAMED = /(?<![\w.])5 ?e\b|\b5th[ -]?ed/i;

export interface Reading {
  /** Absent when the edition named is older, ambiguous or one of several. */
  game?: Game;
  /** Whether the text says which edition. Unnamed is read as fifth. */
  named: boolean;
}

/**
 * Undefined when the text names no edition and does not mention D&D. An edition
 * with no mention of D&D may be any game's, so it never yields one.
 */
export function readDnd(text: string): Reading | undefined {
  const t = spaced(text);
  const revised = REVISED.test(t);
  const found: Array<Game | undefined> = [];
  if (OLDER.test(t)) found.push(undefined);
  if (FOURTH.test(t)) found.push(game('dnd-4e', '4th Edition'));
  if (revised) found.push(game('dnd-5e-2024', '5th Edition (2024)'));
  else if (YEAR.test(t)) found.push(undefined);
  else if (FIFTH_NAMED.test(t)) found.push(FIFTH);
  const dnd = DND.test(t);
  if (found.length) return { game: dnd && found.length === 1 ? found[0] : undefined, named: true };
  return dnd ? { game: FIFTH, named: false } : undefined;
}

export const mentionsDnd = (text: string) => DND.test(spaced(text));
