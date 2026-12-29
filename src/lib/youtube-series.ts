/**
 * Choosing which of a channel's playlists are series worth cataloguing.
 */
import { mentionsDnd, readDnd, type Game } from './dnd-edition.js';
import { creditsFromDescription, type YouTubeVideo } from './sources/youtube.js';

/** "All Episodes" gathers other series; it is not one. */
export const AGGREGATE_TITLE =
  /\b(all (the )?(episodes|videos|campaigns|streams)|every episode|(full|complete) archive)\b|^(all )?uploads$/i;

/**
 * Channels, by YouTube id, whose playlists mix play with other programming.
 *
 * A playlist gathering everything about one game passes the checks below as
 * soon as a single video in it lists a table, so a person has to choose.
 */
export const MIXED_CHANNELS: ReadonlyMap<string, string> = new Map([
  // Its Vaesen playlist was catalogued as a show; most of it was reviews,
  // interviews and how-to videos.
  ['UCaTMQOWurimwIo8lwufEQRA', "a publisher's channel, mixing play with reviews and how-to videos"],
]);

/**
 * How many people the best single description puts at the table.
 *
 * Only game masters and players count: an editor and a composer are credited on
 * anything, played or not. Every video is read, because a campaign often opens
 * on an introduction that lists nobody.
 */
export function tableSize(videos: YouTubeVideo[]): number {
  return Math.max(
    0,
    ...videos.map(
      (v) =>
        new Set(
          creditsFromDescription(v.description)
            .filter((c) => /GM|player/.test(c.role))
            .map((c) => c.name.toLowerCase()),
        ).size,
    ),
  );
}

/** The cast import reads this many episodes, so the gate may count no more. */
export const CAST_EPISODES = 50;

export type NamedBy = 'series title' | 'channel name';

/**
 * The system a playlist states, from its own title or failing that the
 * channel's name. A title naming D&D is settled by the title: an edition held
 * there is not replaced by whatever the channel names.
 */
export function playlistSystem(
  title: string,
  channel: string,
  /** Systems other than Dungeons & Dragons. */
  other: (text: string) => Game | undefined,
): { game: Game; named: boolean; by: NamedBy } | undefined {
  const titled = other(title);
  if (titled) return { game: titled, named: true, by: 'series title' };
  const own = readDnd(title);
  if (own?.game) return { game: own.game, named: own.named, by: 'series title' };
  if (own && mentionsDnd(title)) return undefined;

  const channels = other(channel);
  if (channels) return { game: channels, named: true, by: 'channel name' };
  if (!own) {
    const theirs = readDnd(channel);
    return theirs?.game && { game: theirs.game, named: theirs.named, by: 'channel name' };
  }
  // The title words an edition and the channel names the game. Only fifth is
  // taken this way: "4th Edition" alone is as likely to be another game's.
  const both = readDnd(title, channel)?.game;
  return both && both.id !== 'dnd-4e' ? { game: both, named: true, by: 'series title' } : undefined;
}

/**
 * The system line a swept show carries. It must keep ending "(per the …)." —
 * that is how a show still awaiting its cast is recognised. "System per source"
 * is only for an edition the source states: the audit takes it as sourced.
 */
export function systemDescription({ game, named, by }: { game: Game; named: boolean; by: NamedBy }): string {
  return named
    ? `System per source: ${game.name} ${game.edition} (per the ${by}).`
    : `System: ${game.name} (per the ${by}).`;
}

/** A YAML comment for a system line that rests on an assumption. */
export function systemComment({ game, named, by }: { game: Game; named: boolean; by: NamedBy }): string {
  return named ? '' : `# Filed as ${game.name} ${game.edition}: the ${by} names no edition.\n`;
}

export interface ReadPlaylist {
  videos: YouTubeVideo[];
  /** Why this one cannot become a show whatever it contains. */
  blocked?: string;
}

/**
 * Split a channel's playlists into series and ones to hold, with the reason.
 *
 * They are taken smallest first, so a series is met before any playlist that
 * gathers it up, whatever order the API lists them in. Every playlist counts as
 * seen, including held ones: a gathering of them is no more a series than they
 * are. `seen` carries across channels.
 */
export function selectSeries<T extends ReadPlaylist>(
  playlists: T[],
  seen: Set<string>,
): { series: Array<T & { cast: number }>; held: Array<{ playlist: T; reason: string }> } {
  const series: Array<T & { cast: number }> = [];
  const held: Array<{ playlist: T; reason: string }> = [];

  for (const playlist of [...playlists].sort((a, b) => a.videos.length - b.videos.length)) {
    const repeats = playlist.videos.filter((v) => seen.has(v.id)).length > playlist.videos.length / 2;
    for (const v of playlist.videos) seen.add(v.id);

    const cast = tableSize(playlist.videos.slice(0, CAST_EPISODES));
    if (playlist.blocked) held.push({ playlist, reason: playlist.blocked });
    else if (repeats) held.push({ playlist, reason: 'mostly repeats other playlists' });
    // A system in a title also matches video games and rules videos. A table
    // in the descriptions is the evidence that people played it.
    else if (cast < 2) held.push({ playlist, reason: 'no readable table of players and game master in the descriptions' });
    else series.push({ ...playlist, cast });
  }
  return { series, held };
}
