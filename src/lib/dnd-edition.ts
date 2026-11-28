/**
 * Which Dungeons & Dragons a title or set of tags is talking about.
 *
 * An edition is filed only when it is plainly written. Any other wording that
 * looks like an edition is held: there are more ways to write an old one than
 * can be listed, and a guess is published as fact.
 */
export interface Game { id: string; name: string; edition: string; publisher: string }

const game = (id: string, edition: string): Game =>
  ({ id, name: 'Dungeons & Dragons', edition, publisher: 'Wizards of the Coast' });

const GAMES = {
  '4e': game('dnd-4e', '4th Edition'),
  '5e': game('dnd-5e', '5th Edition (2014)'),
  '2024': game('dnd-5e-2024', '5th Edition (2024)'),
};
type Edition = keyof typeof GAMES;

/** "DnD5e" is "DnD 5e". */
const spaced = (text: string) => text.toLowerCase().replace(/\b(dnd|d&d)(?=\d)/g, '$1 ');

/** Bare "dnd" is not enough; with a number it is, unless that counts shots. */
const DND =
  /d&d|dungeons\s*(?:&|and)?\s*dragons|\bdnd [0-9](?![0-9]|[ -]?shot)|(?<![\w.])5(?:\.5)? ?e\b/;

/** The plain ways to write each edition. Order matters: 5.5 before 5. */
const PLAIN: Array<[Edition, RegExp]> = [
  ['2024', /(?<![\w.])5\.5 ?(?:e\b|edition\b)|(?<=(?:d&d|dnd|dragons) )5\.5(?![\w.])|\b2024 (?:rules|edition)\b/g],
  ['4e', /(?<![\w.])4 ?e\b|(?<![\w.])(?:4th|fourth)[ -](?:edition\b|ed(?![a-z]))\.?/g],
  ['5e', /(?<![\w.])5 ?e\b|(?<![\w.])(?:5th|fifth)[ -](?:edition\b|ed(?![a-z]))\.?/g],
];

const ORDINAL = '(?:\\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth)';

/** What is left that still reads as an edition once the plain forms are gone. */
const OTHER_WORDING = new RegExp(
  [
    // A short number, or 2024, straight after the game: "D&D 4", "D&D v3.5",
    // "D&D (2024)". Any other year is only a date.
    '(?:d&d|dnd|dragons)[\\s:,()\\[\\]–-]*(?:v|ver\\.? |edition )?(?:2024(?!\\d)|\\d{1,2}(?!\\d|[ -]?shot))',
    // "2e", "3.5e".
    '(?<![\\w.])\\d(?:\\.\\d)? ?e\\b',
    `\\b${ORDINAL}[ -](?:edition\\b|ed(?![a-z]))`,
    '\\bedition \\d',
    // A tag or phrase that is only a version number.
    '^3\\.[05]$',
    '\\bo?ad&d\\b',
    '\\badvanced dungeons',
  ].join('|'),
);

/** Level Up: Advanced 5th Edition is another publisher's game. */
const NOT_DND = /\ba5e\b|\badvanced (?:5e\b|5th\b|fifth\b)/;

export interface Reading {
  /** Absent when the edition worded is not one plainly written, or several are. */
  game?: Game;
  /** Whether any edition is worded. None is read as fifth. */
  named: boolean;
}

export const mentionsDnd = (text: string) => DND.test(spaced(text));

/**
 * Read a title, or several tags each on its own. Undefined when nothing words an
 * edition or mentions D&D. An edition with no mention of D&D may be any game's,
 * so it never yields one.
 */
export function readDnd(...texts: string[]): Reading | undefined {
  const editions = new Set<Edition>();
  let other = false;
  let dnd = false;

  for (const text of texts.map(spaced)) {
    dnd ||= DND.test(text);
    let rest = text;
    for (const [edition, pattern] of PLAIN) {
      // A mark, not a space: a number after it does not follow the game.
      const without = rest.replace(pattern, ' § ');
      if (without !== rest) editions.add(edition);
      // "5e (2024)" may mean either set of rules.
      if (without !== rest && edition === '5e' && /\b2024\b/.test(rest)) other = true;
      rest = without;
    }
    other ||= OTHER_WORDING.test(rest) || NOT_DND.test(text);
  }

  if (other || editions.size > 1) return { named: true };
  const [edition] = editions;
  if (edition) return { game: dnd ? GAMES[edition] : undefined, named: true };
  return dnd ? { game: GAMES['5e'], named: false } : undefined;
}
