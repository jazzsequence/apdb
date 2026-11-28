/**
 * Adding a credit to a person, without throwing away evidence.
 *
 * The rule every importer has to follow, and which two of them did not:
 *
 *   A credit that already exists is not a duplicate to discard. It is a
 *   second source for the same fact, and merging it is precisely how
 *   corroboration accumulates.
 *
 * `collect.ts` got this right and said so in a comment. The website and IMDb
 * importers were written later and both did `continue` on a match, which meant
 * that every time IMDb independently confirmed something a fan wiki had
 * already told us — the single most valuable thing a second source can do —
 * the confirmation was silently dropped. 2,299 of 2,307 credits ended up
 * carrying exactly one source, and the corroborated count sat at 8, not
 * because the facts were unsupported but because the support was binned.
 */
import { CreditRole, PartialDate, type Credit, type Source } from './schema.js';

export interface UpsertResult {
  /** 'added' — new credit. 'corroborated' — existing credit gained a source. */
  outcome: 'added' | 'corroborated' | 'already-cited';
  credits: Credit[];
}

/**
 * Two credits describe the same fact when show, season and episode match and
 * the roles are the same kind of job. Requiring the role *label* to match
 * exactly forked appearances where one source said "player" and another said
 * "guest player" — a disagreement about billing, not two appearances.
 */
function sameFact(a: Partial<Credit>, b: Partial<Credit>): boolean {
  return (
    a.show === b.show &&
    (a.season ?? null) === (b.season ?? null) &&
    sameKindOfRole(a.role ?? '', b.role ?? '') &&
    (a.episode ?? null) === (b.episode ?? null) &&
    compatibleCharacter(a.character, b.character)
  );
}

/**
 * Values that catalogues put in the character field which are not characters.
 *
 * TMDB and TheTVDB have one cast category — actor — so a game master is filed
 * as an actor whose "character" is the label the catalogue happened to use.
 * TheTVDB gave Brennan Lee Mulligan the character "Actor" on Worlds Beyond
 * Number, a show he runs.
 */
export const ROLE_LABEL =
  /^(actor|actress|self|host|guest|guest star|self\s*[-–—,]\s*\w+|narrator|announcer|storyteller|story teller|game ?master|dungeon ?master|gm|dm|keeper|marshall?|judge|referee|crew|player|cast|various|additional voices)$/i;

/** A character field worth keeping, or nothing. */
export function realCharacter(value: string | undefined): string | undefined {
  const v = (value ?? '').trim();
  return !v || ROLE_LABEL.test(v) ? undefined : v;
}

/**
 * Roles that describe the same activity at different confidence. Sources
 * routinely disagree about whether an appearance was a regular or a guest
 * slot, and that disagreement should not fork one appearance into two credits.
 */
function sameKindOfRole(a: string, b: string): boolean {
  if (a === b) return true;
  const kind = (r: string) => (r.includes('GM') || r.includes('DM') ? 'gm' : r.includes('player') ? 'player' : r);
  return kind(a) === kind(b);
}

/**
 * Does a show-level credit describe an appearance already recorded against a
 * specific season?
 *
 * Catalogues credit at series level; wikis credit per season. Left alone, both
 * get stored and the person's page shows the same appearance twice — Deborah
 * Ann Woll's Critical Role credit as Twiggy appeared once from IMDb with no
 * season and once from the wiki against Campaign 2. The season-level record is
 * strictly more informative, so the vaguer one is folded into it rather than
 * kept alongside.
 */
export function subsumedBy(vague: Partial<Credit>, specific: Partial<Credit>): boolean {
  if (vague.show !== specific.show) return false;
  if (!sameKindOfRole(vague.role ?? '', specific.role ?? '')) return false;
  if (!compatibleCharacter(vague.character, specific.character)) return false;

  // Show-level folded into season-level.
  if (vague.season === undefined && vague.episode === undefined && specific.season !== undefined) {
    return true;
  }

  // Season-level folded into episode-level, within that same season.
  //
  // The rule above only ever compared "no season at all" against "has a
  // season", so a pair that agreed on the season but disagreed on whether an
  // episode was recorded fell through every merge rule and stayed as two
  // credits. CelebriD&D is built almost entirely of that pair: an episode-level
  // pass read IMDb per episode, a later catalogue pass read the same IMDb page
  // at season level, and fourteen of its twenty-two people ended up credited
  // twice for one appearance. Both credits cited the same IMDb URL, so the
  // show read as far better corroborated than it was while every individual
  // credit stayed single-source.
  if (
    vague.episode === undefined &&
    specific.episode !== undefined &&
    vague.season !== undefined &&
    vague.season === specific.season
  ) {
    return true;
  }

  return false;
}

/**
 * Do two character fields describe the same casting?
 *
 * Requiring them to be equal was too strict and cost 220 merges. Sources
 * disagree about character names in three ordinary ways, none of which means
 * two different appearances:
 *
 *   - One simply does not record a character. Wikis often list a season's cast
 *     without characters while a catalogue names them, or the reverse.
 *   - One names a subset. "Deni$e / Opal" against "Deni$e Bembachula, Opal".
 *   - Spelling, punctuation and honorifics drift.
 *
 * Genuinely different characters — Abubakar Salim as Coru in campaign three
 * and as The Arch Heart elsewhere — share no name part, so they stay separate.
 */
function compatibleCharacter(a: string | undefined, b: string | undefined): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 /]/g, '').replace(/\s+/g, ' ').trim();
  const x = norm(a ?? '');
  const y = norm(b ?? '');
  if (!x || !y) return true;                       // one side is silent
  if (x === y) return true;
  if (x.includes(y) || y.includes(x)) return true; // one names a subset

  // Any shared character name across the "/" separated list counts.
  const parts = (s: string) => new Set(s.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean));
  const [px, py] = [parts(x), parts(y)];
  for (const p of px) {
    if (py.has(p)) return true;
    // "opal" against "opal bembachula"
    for (const q of py) if (p.includes(q) || q.includes(p)) return true;
  }
  return false;
}

/** Is this source already on the credit? Same url, or same person attesting. */
function alreadyCited(credit: Credit, source: Source): boolean {
  return credit.sources.some((s) => {
    if (source.url && s.url) return s.url === source.url;
    if (source.attested_by && s.attested_by) return s.attested_by === source.attested_by;
    return false;
  });
}

/** Catalogues with a single cast category, which cannot express "GM". */
const CATALOGUE_URL = /^https?:\/\/([\w-]+\.)*(imdb\.com|themoviedb\.org|thetvdb\.com)\//i;

/**
 * Is this incoming credit merely "they were involved", against an existing
 * credit that says what they actually did?
 *
 * TMDB and TheTVDB file everybody as an actor, so their credit for a game
 * master arrives as a character-less `player`. Stored alongside the GM credit
 * it reads as one person both running and playing in the same season, which
 * is not what the catalogue meant — it has no way to express "GM" at all.
 * Twenty credits were forked this way.
 *
 * Only applies where the incoming credit names no character. Someone who
 * genuinely did both — Cat Blackard runs The Call of Cthulhu Mystery Program
 * and plays The Announcer in it — names a character, and keeps both credits.
 */
function isBareParticipation(incoming: Partial<Credit>, existing: Partial<Credit>): boolean {
  // Judged from the sources, so the distinction survives `dedupe`: a "player"
  // from anywhere but a catalogue is a statement about what they did.
  return (
    (incoming.sources ?? []).length > 0 &&
    incoming.sources!.every((s) => CATALOGUE_URL.test(s.url ?? '')) &&
    incoming.show === existing.show &&
    (incoming.season ?? null) === (existing.season ?? null) &&
    (incoming.episode ?? null) === (existing.episode ?? null) &&
    realCharacter(incoming.character) === undefined &&
    (incoming.role ?? '').includes('player') &&
    !(existing.role ?? '').includes('player')
  );
}

/**
 * Shows where a series-level credit must not be folded into a season: with more
 * than one, nothing says which season its sources are about.
 */
export const multiSeason = (shows: Array<{ id: string; seasons?: unknown[] }>): Set<string> =>
  new Set(shows.filter((s) => (s.seasons?.length ?? 0) > 1).map((s) => s.id));

/**
 * Merge a credit into a person's existing credits.
 *
 * Where the fact is already recorded, the new source is appended rather than
 * the credit being skipped. Fields the existing record lacks — a character
 * name, an episode locator — are filled in, but never overwritten: the first
 * importer to record something specific keeps it.
 */
export function upsertCredit(
  existing: Credit[],
  incoming: Credit,
  options: {
    /** The source states the role, so "player" means player. */
    explicitRole?: boolean;
    /**
     * Leave a credit that names no season where it is, rather than file its
     * sources on one. True for a show with several seasons; required so that no
     * importer can forget to say.
     */
    keepSeriesLevel: boolean;
  },
): UpsertResult {
  // A catalogue saying "they were in this" does not contradict a source saying
  // what they did. It corroborates it.
  const moreSpecific = options.explicitRole
    ? undefined
    : existing.find((c) => isBareParticipation(incoming, c));
  if (moreSpecific) {
    const fresh = incoming.sources.filter((s) => !alreadyCited(moreSpecific, s));
    if (fresh.length === 0) return { outcome: 'already-cited', credits: existing };
    const merged = { ...moreSpecific, sources: [...moreSpecific.sources, ...fresh] };
    return {
      outcome: 'corroborated',
      credits: existing.map((c) => (c === moreSpecific ? merged : c)),
    };
  }

  // A vague incoming credit that an existing specific one already covers is
  // corroboration for that one, not a new row. Gated on `episode` rather than
  // `season`: a credit that names a season but no episode is still the vaguer
  // of the pair when an episode-level record for that season exists, and
  // gating on `season` meant subsumedBy was never consulted for it.
  // A series-level record already held is where another series-level source
  // belongs: it says nothing about any one season.
  const stays =
    incoming.season === undefined &&
    (options.keepSeriesLevel || existing.some((c) => c.season === undefined && sameFact(c, incoming)));
  // Staying apart is for new evidence. Pages a season credit already cites add
  // none, and would only list the appearance twice.
  if (stays && incoming.episode === undefined) {
    const seasons = existing.filter((c) => subsumedBy(incoming, c));
    if (seasons.length && incoming.sources.every((s) => seasons.some((c) => alreadyCited(c, s)))) {
      return { outcome: 'already-cited', credits: existing };
    }
  }

  if (incoming.episode === undefined && !stays) {
    const covered = existing.filter((c) => subsumedBy(incoming, c));
    if (covered.length > 0) {
      let credits = existing;
      let changed = false;
      for (const target of covered) {
        const fresh = incoming.sources.filter((s) => !alreadyCited(target, s));
        if (fresh.length === 0) continue;
        changed = true;
        const merged = { ...target, sources: [...target.sources, ...fresh] };
        credits = credits.map((c) => (c === target ? merged : c));
      }
      return changed
        ? { outcome: 'corroborated', credits }
        : { outcome: 'already-cited', credits: existing };
    }
  }

  const match = existing.find((c) => sameFact(c, incoming));
  if (!match) {
    return { outcome: 'added', credits: [...existing, incoming] };
  }

  const newSources = incoming.sources.filter((s) => !alreadyCited(match, s));
  if (newSources.length === 0) {
    return { outcome: 'already-cited', credits: existing };
  }

  const merged: Credit = {
    ...match,
    character: match.character ?? incoming.character,
    // A guest's note says nothing true about a regular or GM credit.
    note:
      match.note ??
      (incoming.note === GUEST_NOTE && !match.role.startsWith('guest') ? undefined : incoming.note),
    sources: [...match.sources, ...newSources],
  };
  if (merged.character === undefined) delete (merged as Partial<Credit>).character;
  if (merged.note === undefined) delete (merged as Partial<Credit>).note;

  return {
    outcome: 'corroborated',
    credits: existing.map((c) => (c === match ? merged : c)),
  };
}

/**
 * A role a source actually stated, in this project's vocabulary.
 *
 * A filmography "role" cell is as often a character name or "Herself" as it is
 * a job. Those state no role, and writing them through fails validation.
 */
export function statedRole(value: string | undefined): CreditRole | undefined {
  const v = (value ?? '').trim();
  const known = CreditRole.options.find((r) => r.toLowerCase() === v.toLowerCase());
  if (known) return known;
  if (/^(dungeon ?master|game ?master|dm|gm|storyteller|keeper)$/i.test(v)) return 'GM/DM';
  return undefined;
}

/** The first year of "2019–present" or "2019–2021", if it is a usable date. */
export function startYear(value: string | undefined): string | undefined {
  const first = value?.match(/\d{4}/)?.[0];
  return first && PartialDate.safeParse(first).success ? first : undefined;
}

/**
 * Why a claim from a prose reference must not be merged automatically.
 *
 * `upsertCredit` spreads a season-less credit across every season it could
 * cover. That suits a catalogue listing a series cast; a sentence about one
 * season then appears to corroborate all of them.
 */
export function ambiguousClaim(
  existing: Credit[],
  incoming: Pick<Credit, 'show' | 'season' | 'role'>,
  seasonCount: number,
): 'season-unstated' | 'role-conflict' | undefined {
  const onShow = existing.filter((c) => c.show === incoming.show);
  if (incoming.season === undefined && seasonCount > 1 && onShow.some((c) => c.season !== undefined)) {
    return 'season-unstated';
  }
  const inScope = onShow.filter(
    (c) => incoming.season === undefined || c.season === undefined || c.season === incoming.season,
  );
  if (inScope.length > 0 && !inScope.some((c) => sameKindOfRole(c.role, incoming.role))) {
    return 'role-conflict';
  }
  return undefined;
}

/** The note the schema requires of a guest credit that names no episode. */
export const GUEST_NOTE = 'Listed as a guest; the source does not identify specific episodes.';

/** A quotation cut at a word boundary, and marked as cut. */
export function excerpt(text: string, max = 300): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–—-]+$/, '')} …`;
}
