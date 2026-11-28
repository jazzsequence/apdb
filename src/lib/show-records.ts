import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { DATA_ROOT } from './load.js';

/** Every show file, parsed but not validated. */
export async function readShows(): Promise<Array<{ id: string; seasons?: unknown[] }>> {
  const dir = join(DATA_ROOT, 'shows');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.yml'));
  return Promise.all(files.map(async (f) => parse(await readFile(join(dir, f), 'utf8'))));
}
