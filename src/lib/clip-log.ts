/**
 * Shorten a long log from the middle, on line boundaries, and say so.
 *
 * What a pass added or could not search is printed first and what it held back
 * last, so neither end can be dropped.
 */
export function clipLog(body: string, max = 20000): string {
  if (body.length <= max) return body;
  // One enormous line must not use up an end's whole share.
  const longest = Math.floor(max * 0.2);
  const lines = body.split('\n').map((l) => (l.length > longest ? `${l.slice(0, longest)} [… cut]` : l));
  const take = (from: string[], budget: number) => {
    const kept: string[] = [];
    for (const line of from) {
      budget -= line.length + 1;
      if (budget < 0) break;
      kept.push(line);
    }
    return kept;
  };
  const head = take(lines, max * 0.4);
  const tail = take(lines.slice(head.length).reverse(), max * 0.6).reverse();
  const omitted = lines.length - head.length - tail.length;
  const marker = omitted ? [`[… ${omitted} line(s) omitted here; the run's artifact has the whole log …]`] : [];
  return [...head, ...marker, ...tail].join('\n');
}
