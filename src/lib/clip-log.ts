/**
 * Shorten a long log from the middle, on line boundaries, and say so.
 *
 * What a pass added or could not search is printed first and what it held back
 * last, so neither end can be dropped.
 */
export function clipLog(body: string, max = 20000): string {
  if (body.length <= max) return body;
  const lines = body.split('\n');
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
  return [...head, `[… ${omitted} line(s) omitted here; the run's artifact has the whole log …]`, ...tail].join('\n');
}
