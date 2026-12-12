import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('node-caged benchmark result check', () => {
  it('reports every runtime without a measurement and exits non-zero', () => {
    const scratch = mkdtempSync(join(tmpdir(), 'node-caged-benchmark-'));
    temporaryDirectories.push(scratch);
    mkdirSync(join(scratch, 'results'));
    writeFileSync(join(scratch, 'results/node24-1-typecheck.json'), '{}\n');
    writeFileSync(join(scratch, 'results/caged26-1-typecheck.json'), '{}\n');

    const result = spawnSync('bash', [
      'scripts/node-caged-benchmark/check-results.sh',
      scratch,
      'node24',
      'node26',
      'caged26',
    ], { encoding: 'utf8' });

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('MISSING variants: node26');
  });
});
