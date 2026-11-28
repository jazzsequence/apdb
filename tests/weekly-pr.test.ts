import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

/** Run the workflow's pull request step with git and gh replaced by recorders. */
function pullRequestStep(openPr: string) {
  const workflow = parse(readFileSync('.github/workflows/discovery.yml', 'utf8'));
  const step = workflow.jobs.sweep.steps.find((s: any) => s.name === 'Open or update the pull request');
  const script = step.run.replace(/\$\{\{[^}]*steps\.added\.outputs\.(\w+)[^}]*\}\}/g, (_: string, k: string) => `<${k}>`)
    .replace(/\$\{\{[^}]*\}\}/g, 'value');
  const dir = mkdtempSync(join(tmpdir(), 'pr-step-'));
  try {
    mkdirSync(join(dir, 'bin'));
    mkdirSync(join(dir, 'out'));
    writeFileSync(join(dir, 'out/dedupe.log'), '(0 folded)\n');
    // `diff --cached --quiet` must report changes, or the step stops early.
    writeFileSync(join(dir, 'bin/git'), '#!/bin/sh\n[ "$1" = diff ] && exit 1\nexit 0\n');
    writeFileSync(
      join(dir, 'bin/gh'),
      `#!/bin/sh\nprintf '%s\\n' "$*" >> calls.log\n[ "$1 $2" = "pr list" ] && printf '%s' "${openPr}"\nexit 0\n`,
    );
    for (const f of ['bin/git', 'bin/gh']) chmodSync(join(dir, f), 0o755);
    const run = spawnSync('bash', ['-c', script], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: `${join(dir, 'bin')}:/usr/bin:/bin` },
    });
    assert.equal(run.status, 0, run.stderr);
    const body = join(dir, 'out/pr-body.md');
    return {
      calls: readFileSync(join(dir, 'calls.log'), 'utf8'),
      body: existsSync(body) ? readFileSync(body, 'utf8') : '',
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('an open weekly pull request gets the new title and description', () => {
  const { calls, body } = pullRequestStep('46');
  assert.match(calls, /api -X PATCH repos\/value\/pulls\/46 -f title=Weekly import — <shows> show\(s\), <credits> credit\(s\) -F body=@out\/pr-body\.md/);
  assert.doesNotMatch(calls, /pr create/);
  assert.match(body, /^Records added by the weekly import\./);
  assert.match(body, /\| Portraits \| <portraits> \|/);
  assert.match(body, /`no_auto_image: true`/);
});

test('with none open, the pull request is created from the same text', () => {
  const { calls } = pullRequestStep('');
  assert.match(calls, /pr create --head discovery\/weekly --base value --title Weekly import — <shows> show\(s\), <credits> credit\(s\) --body-file out\/pr-body\.md/);
  assert.doesNotMatch(calls, /PATCH/);
});
