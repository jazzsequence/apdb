#!/usr/bin/env tsx
/**
 * Import actual-play series from the Internet Archive.
 *
 * Archive is where shows go when they stop — productions whose sites are gone
 * and whose feeds are dead. No other index has them because there is no live
 * source left to find.
 *
 *   npm run import:archive -- --dry-run
 *   npm run import:archive -- --min-episodes 5
 */
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { fetchArchiveArt } from '../src/lib/images.js';
import { knownCatalogue } from '../src/lib/known.js';
import { newUploads } from '../src/lib/archive-uploads.js';
import { failed } from '../src/lib/failures.js';
import { DATA_ROOT } from '../src/lib/load.js';
import { systemFor } from '../src/lib/sources/archive-systems.js';
import { groupIntoSeries, searchActualPlay } from '../src/lib/sources/archive.js';

const args = process.argv.slice(2);
const flag = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (n: string) => args.includes(`--${n}`);

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 55)
    .replace(/-+$/, '');
}

async function main() {
  const minEpisodes = Number.parseInt(flag('min-episodes') ?? '4', 10);

  // Archive caps rows per request; two pages is plenty for this subject.
  // Both pages or nothing: a series split across them would be written with a
  // wrong episode count and dates, and later runs would not correct it.
  const pages = await Promise.allSettled([searchActualPlay(500, 1), searchActualPlay(500, 2)]);
  const broken = pages.flatMap((p) => (p.status === 'rejected' ? [String(p.reason?.message ?? p.reason)] : []));
  if (broken.length) {
    failed(`\nArchive search failed, so no shows were imported: ${broken.join('; ')}\n`);
    return;
  }
  const items = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []));
  const series = groupIntoSeries(items, minEpisodes);

  console.log(`\n${items.length} archived episodes -> ${series.length} series (>= ${minEpisodes} episodes).\n`);

  const existingShows = new Set(
    (await readdir(join(DATA_ROOT, 'shows'))).map((f) => f.replace('.yml', '')),
  );
  const existingChannels = new Set(
    (await readdir(join(DATA_ROOT, 'channels'))).map((f) => f.replace('.yml', '')),
  );
  const existingGames = new Set(
    (await readdir(join(DATA_ROOT, 'games'))).map((f) => f.replace('.yml', '')),
  );

  const known = await knownCatalogue();
  const archiveDates = known.archiveDates;
  const added = new Set<string>();
  const held: string[] = [];
  let newChannels = 0;
  const noSystem: string[] = [];

  for (const s of series) {
    try {
      const game = systemFor(s);
      if (!game) {
        noSystem.push(`${s.creator}: ${s.title.slice(0, 44)} (${s.items.length} eps)`);
        continue;
      }

      const showId = slugify(s.title);
      const slug = slugify(s.creator);
      if (!showId || !slug) continue;
      const channelId = known.channelId(slug, s.creator) ?? slug;

      const label = `${s.creator}: ${s.title.slice(0, 44)}`;
      if (s.items.some((i) => known.archiveItems.has(i.identifier.toLowerCase()))) {
        // Uploads are grouped by creator, so a second campaign arrives in the
        // same group as the one we hold.
        const fresh = newUploads(s.items, archiveDates);
        if (fresh > 0) held.push(`${label} — ${fresh} upload(s) newer than what is catalogued`);
        continue;
      }
      const tagged = known.shows.tagged(s.subjects);
      if (tagged) {
        held.push(`${label} — tagged "${tagged}", a catalogued show`);
        continue;
      }
      if (existingShows.has(showId)) {
        held.push(`${label} — a show with the id "${showId}" already exists`);
        continue;
      }
      // Uploads are grouped by creator, so a creator we already hold shows for
      // cannot be told apart from those shows by title alone.
      if (known.channelHasShows(channelId)) {
        held.push(`${label} — channel "${channelId}" already has a show`);
        continue;
      }
      if (!s.items.every((i) => systemFor({ title: i.title, subjects: i.subjects, items: [i], episode: true })?.id === game.id)) {
        held.push(`${label} — episodes do not all name ${game.name}; may be several series`);
        continue;
      }

      if (has('dry-run')) {
        console.log(
          `  ${String(s.items.length).padStart(4)} eps  ${s.title.slice(0, 42).padEnd(42)} ${game.name.slice(0, 22).padEnd(22)} ${s.creator.slice(0, 24)}`,
        );
        continue;
      }

      if (!existingGames.has(game.id)) {
        await writeFile(join(DATA_ROOT, 'games', `${game.id}.yml`), stringify(game), 'utf8');
        existingGames.add(game.id);
      }

      if (!existingChannels.has(channelId)) {
        await writeFile(
          join(DATA_ROOT, 'channels', `${channelId}.yml`),
          stringify({
            id: channelId,
            name: s.creator.slice(0, 80),
            type: 'indie studio',
            description: 'Independent producer; episodes preserved on the Internet Archive.',
            links: { website: `https://archive.org/search?query=creator%3A%22${encodeURIComponent(s.creator)}%22` },
          }),
          'utf8',
        );
        existingChannels.add(channelId);
        newChannels += 1;
      }

      await writeFile(
        join(DATA_ROOT, 'shows', `${showId}.yml`),
        stringify({
          id: showId,
          title: s.title.slice(0, 80),
          channels: [channelId],
          format: 'podcast',
          status: 'unknown',
          description:
            `Preserved on the Internet Archive. System per the uploader's own tags: ${game.name}.` +
            (s.licenseUrl ? ` Uploader licence: ${s.licenseUrl}.` : ''),
          links: { website: `https://archive.org/details/${s.items[0]!.identifier}` },
          seasons: [
            {
              ordinal: 1,
              game: game.id,
              episode_count: s.items.length,
              ...(s.earliest ? { started: s.earliest } : {}),
              ...(s.latest && s.latest !== s.earliest ? { ended: s.latest } : {}),
            },
          ],
        }),
        'utf8',
      );
      existingShows.add(showId);
      added.add(showId);
      console.log(`  + ${s.title.slice(0, 42).padEnd(42)} ${game.name.slice(0, 20).padEnd(20)} ${s.items.length} eps`);
    } catch (error) {
      // One failure costs this item, not the ones after it.
      failed(`  ✗ ${s.creator}: ${(error as Error).message}`);
    }
  }

  if (!has('dry-run')) {
    await fetchArchiveArt(added);
    console.log(`\n${newChannels} channel(s), ${added.size} show(s) added from the Internet Archive.`);
  }

  if (held.length) {
    console.log(`\n${held.length} series held for review:`);
    for (const h of held) console.log(`   ${h}`);
  }

  if (noSystem.length) {
    console.log(`\n${noSystem.length} series skipped — tags name no system or edition, so none was assumed:`);
    for (const n of noSystem.slice(0, 10)) console.log(`   ${n}`);
  }
  console.log('');
}

main().catch((e: unknown) => {
  console.error(`\n${(e as Error).message}\n`);
  process.exit(1);
});
