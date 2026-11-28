import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { DATA_ROOT, listDataFiles } from './load.js';

/** Every show file the loader would read, parsed but not validated. */
export async function readShows(): Promise<Array<{ id: string; seasons?: unknown[] }>> {
  const files = await listDataFiles(join(DATA_ROOT, 'shows'));
  return Promise.all(files.map(async (f) => parse(await readFile(f, 'utf8'))));
}
