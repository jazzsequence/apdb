/**
 * Which game an Internet Archive series says it plays.
 */
import type { ArchiveItem } from './archive.js';

interface Game { id: string; name: string; edition: string; publisher: string }

/** Subject tags map to systems — the uploader's own tagging, not a guess. */
const SYSTEMS: [RegExp, Game][] = [
  [/red markets/i, { id: 'red-markets', name: 'Red Markets', edition: '1st Edition', publisher: 'Hebanon Games' }],
  [/13th age/i, { id: '13th-age', name: '13th Age', edition: '1st Edition', publisher: 'Pelgrane Press' }],
  [/shadowrun/i, { id: 'shadowrun', name: 'Shadowrun', edition: '5th Edition', publisher: 'Catalyst Game Labs' }],
  [/call of cthulhu/i, { id: 'call-of-cthulhu', name: 'Call of Cthulhu', edition: '7th Edition', publisher: 'Chaosium' }],
  [/pathfinder/i, { id: 'pathfinder-1e', name: 'Pathfinder', edition: '1st Edition', publisher: 'Paizo' }],
  [/savage worlds/i, { id: 'savage-worlds-deluxe', name: 'Savage Worlds', edition: 'Deluxe Edition', publisher: 'Pinnacle Entertainment Group' }],
  [/\bfate\b/i, { id: 'fate-core', name: 'Fate', edition: 'Core', publisher: 'Evil Hat Productions' }],
  [/gurps/i, { id: 'gurps', name: 'GURPS', edition: '4th Edition', publisher: 'Steve Jackson Games' }],
  [/vampire|masquerade/i, { id: 'vampire-the-masquerade-v5', name: 'Vampire: The Masquerade', edition: '5th Edition', publisher: 'Renegade Game Studios' }],
  [/traveller/i, { id: 'traveller', name: 'Traveller', edition: 'Mongoose 2nd Edition', publisher: 'Mongoose Publishing' }],
  [/apocalypse world|pbta/i, { id: 'powered-by-the-apocalypse', name: 'Powered by the Apocalypse', edition: 'N/A', publisher: 'Various' }],
  [/dungeon world/i, { id: 'dungeon-world', name: 'Dungeon World', edition: '1st Edition', publisher: 'Sage Kobold Productions' }],
];

const dnd = (id: string, edition: string): Game =>
  ({ id, name: 'Dungeons & Dragons', edition, publisher: 'Wizards of the Coast' });

/** Fifth edition was published in August 2014. */
const FIFTH_EDITION = '2014-08';

export function systemFor(series: {
  title: string;
  subjects: string[];
  items: Array<Pick<ArchiveItem, 'date' | 'published'>>;
}): Game | undefined {
  const text = [...series.subjects, series.title].join(' ');
  for (const [re, game] of SYSTEMS) if (re.test(text)) return game;
  if (!/d&d|dungeons (and|&) dragons|\b5e\b/i.test(text)) return undefined;
  if (/\b4(th)?[ -]?ed(ition|\.)?(?![a-z])|\b4e\b/i.test(text)) return dnd('dnd-4e', '4th Edition');
  if (/\b5\.5 ?e\b/i.test(text)) return dnd('dnd-5e-2024', '5th Edition (2024)');
  const fifth = dnd('dnd-5e', '5th Edition (2014)');
  if (/\b5e\b|\b5th[ -]?ed/i.test(text)) return fifth;
  if (/\b3\.5|\b(1st|2nd|3rd)[ -]?ed/i.test(text)) return undefined;
  // A bare "D&D" from before fifth edition existed is some other edition.
  const first = series.items.map((i) => i.date ?? i.published).filter((d): d is string => Boolean(d)).sort()[0];
  return first && first.slice(0, 7) < FIFTH_EDITION ? undefined : fifth;
}
