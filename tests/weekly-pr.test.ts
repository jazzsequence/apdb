import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

/**
 * Run the workflow's pull request step with git and gh replaced by recorders.
 * `open` is what the list call returns before its --jq filter, which the
 * stand-in applies with the real jq.
 */
function pullRequestStep(open: Array<{ number: number; isCrossRepository: boolean }>, fail = '') {
  const workflow = parse(readFileSync('.github/workflows/discovery.yml', 'utf8'));
  const step = workflow.jobs.sweep.steps.find((s: any) => s.name === 'Open or update the pull request');
  const script = step.run
    .replace(/\$\{\{[^}]*steps\.added\.outputs\.(\w+)[^}]*\}\}/g, (_: string, k: string) => `<${k}>`)
    .replace(/\$\{\{[^}]*default_branch[^}]*\}\}/g, 'main')
    .replace(/\$\{\{[^}]*\}\}/g, 'value');
  const dir = mkdtempSync(join(tmpdir(), 'pr-step-'));
  try {
    mkdirSync(join(dir, 'bin'));
    mkdirSync(join(dir, 'out'));
    writeFileSync(join(dir, 'out/dedupe.log'), '(0 folded)\n');
    writeFileSync(join(dir, 'open.json'), JSON.stringify(open));
    // `diff --cached --quiet` must report changes, or the step stops early.
    writeFileSync(join(dir, 'bin/git'), '#!/bin/sh\n[ "$1" = diff ] && exit 1\nexit 0\n');
    writeFileSync(
      join(dir, 'bin/gh'),
      [
        '#!/bin/sh',
        `printf '%s\\n' "$*" >> calls.log`,
        `case "$1 $2" in "${fail}") echo "gh: HTTP 502" >&2; exit 1 ;; esac`,
        'if [ "$1 $2" = "pr list" ]; then',
        '  while [ "$1" != "--jq" ]; do shift; done',
        '  jq -r "$2" open.json',
        'fi',
        'exit 0',
        '',
      ].join('\n'),
    );
    for (const f of ['bin/git', 'bin/gh']) chmodSync(join(dir, f), 0o755);
    const run = spawnSync('bash', ['-c', script], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}` },
    });
    const body = join(dir, 'out/pr-body.md');
    return {
      status: run.status,
      output: run.stdout + run.stderr,
      calls: readFileSync(join(dir, 'calls.log'), 'utf8'),
      body: existsSync(body) ? readFileSync(body, 'utf8') : '',
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const own = { number: 46, isCrossRepository: false };
const fork = { number: 99, isCrossRepository: true };
const created =
  /pr create --head discovery\/weekly --base main --title Weekly import — <shows> show\(s\), <credits> credit\(s\) --body-file out\/pr-body\.md/;

test('an open weekly pull request gets the new title and description', () => {
  const { status, output, calls, body } = pullRequestStep([fork, own]);
  assert.equal(status, 0, output);
  assert.match(calls, /pr list --head discovery\/weekly --base main /);
  assert.match(calls, /api -X PATCH repos\/value\/pulls\/46 -f title=Weekly import — <shows> show\(s\), <credits> credit\(s\) -F body=@out\/pr-body\.md/);
  assert.doesNotMatch(calls, /pr create|pulls\/99/);
  assert.match(body, /^Records added by the weekly import\./);
  assert.match(body, /\| Portraits \| <portraits> \|/);
  assert.match(body, /`no_auto_image: true`/);
  assert.match(body, /rewrites\s+this title and description, so keep notes in comments/);
});

test('with none of its own open, the pull request is created from the same text', () => {
  for (const open of [[], [fork]]) {
    const { status, output, calls } = pullRequestStep(open);
    assert.equal(status, 0, output);
    assert.match(calls, created);
    assert.doesNotMatch(calls, /PATCH/);
  }
});

test('each failing call says the branch is pushed and where to go', () => {
  const compare = /value\/value\/compare\/discovery\/weekly\?expand=1/;
  for (const [open, fail, error, next] of [
    [[own], 'pr list', /Could not look for an open pull request/, /open a pull request if there is none:\n/],
    [[own], 'api -X', /PR #46 has the new data but still shows the old title/, /The open pull request: value\/value\/pull\/46\n/],
    [[], 'pr create', /Could not open the pull request/, /Open it by hand:\n/],
  ] as const) {
    const { status, output } = pullRequestStep([...open], fail);
    assert.equal(status, 1, fail);
    assert.match(output, error);
    assert.match(output, next);
    assert.match(output, /'discovery\/weekly' IS pushed — this run's work is not lost\./);
    // A known pull request is linked itself; otherwise the comparison is.
    assert.equal(compare.test(output), fail !== 'api -X', fail);
  }
});
