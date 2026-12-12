import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');

describe('content schema canonical distractors', () => {
  it('rejects a canonically equivalent distractor and accepts a different one', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'chabiko-schema-'));
    const answer = 'が';
    const equivalentDistractor = 'か\u3099';

    const validate = (distractor: string) => {
      const fixture = path.join(directory, 'lesson.json');
      writeFileSync(fixture, JSON.stringify({
        lessons: [{
          id: 'lesson-canonical-distractor',
          titleJa: 'テスト',
          level: 'beginner',
          canDoJa: 'テストする',
          learnerOutcomeJa: 'テストする',
          hookJa: 'テスト',
          travelScenario: 'food',
          coreSentence: '測試',
          reviewStatus: 'reviewed',
          chunks: [],
          kanjiBridgeNotes: [],
          soundFocus: [],
          reviewPrompts: [{ promptJa: '答えは何ですか', answerJa: answer, distractorsJa: [distractor] }],
          travelTask: '練習する',
        }],
      }));
      return spawnSync('python3', ['scripts/validate-content-schema.py', '--check', fixture], {
        cwd: root,
        encoding: 'utf8',
      });
    };

    try {
      const rejected = validate(equivalentDistractor);
      expect(rejected.status, rejected.stderr || rejected.stdout).not.toBe(0);
      expect(rejected.stdout).toMatch(/review prompt.*distractor/i);

      const accepted = validate('き');
      expect(accepted.status, accepted.stderr || accepted.stdout).toBe(0);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
