// @vitest-environment happy-dom

import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAllRenderableLessons } from '../src/content/loadLessons';
import { buildTaiwanTravelQuestions } from '../src/domain/taiwanTravelAssessment';
import {
  buildTaiwanTravelAssessmentPayload,
  serializeTaiwanTravelAssessmentPayload,
} from '../src/content/taiwanTravelAssessmentPayload';
import { initTaiwanTravelQuiz } from '../src/client/taiwanTravelQuiz';
import {
  TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY,
  TAIWAN_TRAVEL_ASSESSMENT_VERSION,
  TAIWAN_TRAVEL_QUIZ_ATTEMPT_KEY,
  TaiwanTravelAssessmentStore,
} from '../src/lib/taiwanTravelAssessmentStore';
import { TAIWAN_TRAVEL_PATH_ROUTE } from '../src/domain/taiwanTravelQuizNavigation';

const LESSON_PROGRESS_KEY = 'chabiko_completed_lessons';

beforeEach(() => {
  window.localStorage.clear();
});

function createQuizRoot(lessonIds: string[]): HTMLElement {
  const root = document.createElement('section');
  root.dataset.taiwanTravelQuiz = '';
  root.innerHTML =
    '<nav><a href="/">back</a></nav>' +
    '<p data-quiz-total></p><p data-quiz-progress></p><p data-quiz-score></p>' +
    '<div data-quiz-card></div>' +
    `<script type="application/json" id="taiwan-travel-quiz-data">${JSON.stringify({ lessonIds })}</script>`;
  document.body.append(root);
  return root;
}

/** Click the option whose text matches the current question's correct answer,
 *  then submit, then advance. */
function answerCorrectly(
  root: HTMLElement,
  correctAnswer: string,
): void {
  const optionButtons = root.querySelectorAll<HTMLButtonElement>(
    '[data-action="select"]',
  );
  let target: HTMLButtonElement | null = null;
  optionButtons.forEach((button) => {
    if (button.textContent === correctAnswer) target = button;
  });
  expect(target, `expected an option labelled '${correctAnswer}'`).not.toBeNull();
  target!.click();
  const submit = root.querySelector<HTMLButtonElement>('[data-action="submit"]')!;
  submit.click();
  root.querySelector<HTMLButtonElement>('[data-action="next"]')!.click();
}

function driveFullAttempt(root: HTMLElement, correct: boolean): void {
  const questions = buildTaiwanTravelQuestions(loadAllRenderableLessons());
  for (let index = 0; index < questions.length; index++) {
    const optionButtons = root.querySelectorAll<HTMLButtonElement>(
      '[data-action="select"]',
    );
    if (correct) {
      answerCorrectly(root, questions[index].answerJa);
    } else {
      // Pick a guaranteed-wrong option: the first option that is not the answer.
      const wrong = [...optionButtons].find(
        (button) => button.textContent !== questions[index].answerJa,
      );
      expect(wrong).toBeDefined();
      wrong!.click();
      root.querySelector<HTMLButtonElement>('[data-action="submit"]')!.click();
      root.querySelector<HTMLButtonElement>('[data-action="next"]')!.click();
    }
  }
}

describe('taiwan travel assessment route', () => {
  it('routes to /paths/taiwan-travel/quiz/ with the #366 breadcrumb and TrackNav', async () => {
    const route = await readFile('src/pages/paths/taiwan-travel/quiz/index.astro', 'utf8');
    const component = await readFile('src/components/TaiwanTravelQuiz.astro', 'utf8');
    const client = await readFile('src/client/taiwanTravelQuiz.ts', 'utf8');

    expect(route).toContain('buildTaiwanTravelAssessmentPayload()');
    expect(TAIWAN_TRAVEL_PATH_ROUTE).toBe('/paths/taiwan-travel/');
    expect(route).toContain("{ label: 'ホーム', href: '/' },");
    expect(route).toContain(
      "{ label: '台湾旅行', href: TAIWAN_TRAVEL_PATH_ROUTE },",
    );
    expect(route).toContain('{ label: \'総合テスト\' }');
    expect(route).toContain(
      "{ label: 'レッスン', href: TAIWAN_TRAVEL_PATH_ROUTE },",
    );
    expect(component).toContain(
      '<a href={TAIWAN_TRAVEL_PATH_ROUTE}>← 台湾旅行に戻る</a>',
    );
    expect(route).not.toContain('/#taiwan-travel-path');
    expect(route).not.toContain("{ label: 'レッスン', href: '/lessons/lesson-001/' },");
    expect(component).not.toContain('<a href="/">← 台湾旅行に戻る</a>');
    // The quiz route is imported from the single navigation-config source,
    // never hardcoded in the page.
    expect(route).toContain('TAIWAN_TRAVEL_ASSESSMENT_ROUTE');
    expect(route).not.toContain("'/paths/taiwan-travel/quiz/'");
    expect(route).toContain('総合テスト');

    // The image-free guarantee is structural: no image is ever emitted.
    expect(route).not.toContain('<img');
    expect(component).not.toContain('<img');
    expect(client).not.toMatch(/createElement\(['"]img['"]\)|querySelector\(['"]img['"]\)/);

    // Deterministic client: no randomness, no time, no fetch, no lesson-progress
    // writes. The isolated assessment store is the only storage interaction.
    expect(client).not.toMatch(/Math\.random|Date\b|fetch\(/);
    expect(client).not.toContain(LESSON_PROGRESS_KEY);
  });

  it('builds a payload of exactly the 24 ordered lesson ids', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    expect(payload.lessonIds).toEqual([
      'lesson-001',
      'lesson-002',
      'lesson-003',
      'lesson-004',
      'lesson-005',
      'lesson-006',
      'lesson-007',
      'lesson-008',
      'lesson-009',
      'lesson-010',
      'lesson-011',
      'lesson-012',
      'lesson-013',
      'lesson-014',
      'lesson-015',
      'lesson-016',
      'lesson-017',
      'lesson-018',
      'lesson-019',
      'lesson-020',
      'lesson-021',
      'lesson-022',
      'lesson-023',
      'lesson-024',
    ]);
    const serialized = serializeTaiwanTravelAssessmentPayload(payload);
    expect(serialized).not.toContain('promptJa');
    expect(serialized).not.toContain('answerJa');
  });
});

describe('taiwan travel assessment route — containment and focus contract', () => {
  async function readSource(): Promise<{ route: string; component: string }> {
    return {
      route: await readFile('src/pages/paths/taiwan-travel/quiz/index.astro', 'utf8'),
      component: await readFile('src/components/TaiwanTravelQuiz.astro', 'utf8'),
    };
  }

  it('bounds the page and card with no horizontal overflow at narrow widths', async () => {
    const { route, component } = await readSource();
    // Page width is bounded by the container; every card surface keeps
    // min-width: 0 so nothing escapes at 320px.
    expect(route).toMatch(/\.taiwan-travel-quiz-page\s*\{[^}]*width:\s*min\(100%, 44rem\)/);
    expect(route).toMatch(/\.taiwan-travel-quiz-page\s*\{[^}]*min-width:\s*0/);
    expect(component).toMatch(/\.taiwan-travel-quiz\s*\{[^}]*min-width:\s*0/);
    expect(component).toMatch(/\.taiwan-travel-quiz-card\s*\{[^}]*min-width:\s*0/);
    // Long Japanese copy and option text wrap instead of overflowing.
    for (const selector of [
      '.taiwan-travel-quiz-prompt',
      '.taiwan-travel-quiz-option',
      '.taiwan-travel-quiz-answer',
    ]) {
      expect(
        component.match(
          new RegExp(`${selector}\\s*\\{[^}]*overflow-wrap:\\s*anywhere`),
        ),
        `${selector} should wrap long text`,
      ).not.toBeNull();
    }
    // No nowrap on text-bearing elements.
    for (const styles of [route, component]) {
      const nowrap = styles
        .split('}')
        .filter(
          (rule) =>
            (rule.includes('__lead') ||
              rule.includes('__prompt') ||
              rule.includes('__option') ||
              rule.includes('__answer') ||
              rule.includes('__completion-')) &&
            rule.includes('white-space') &&
            !rule.includes('normal'),
        );
      expect(nowrap).toHaveLength(0);
    }
  });

  it('keeps every interactive control a native focusable target with a visible focus style', async () => {
    const { component } = await readSource();
    expect(component).toContain('outline: 3px solid var(--jade);');
    expect(component).toMatch(
      /\.taiwan-travel-quiz-option:focus-visible,\s*\.taiwan-travel-quiz-action:focus-visible/,
    );
    // Native buttons, >=44px targets, never outline:hidden/display:none.
    expect(component).toContain('min-height: 2.75rem;');
    expect(component).not.toContain('outline: none');
    expect(component).not.toContain('display: none');
  });
});

describe('taiwan travel assessment client', () => {
  it('exposes only the source prompt and option buttons before commitment (answer-safe)', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    initTaiwanTravelQuiz(root);

    expect(root.querySelectorAll('img')).toHaveLength(0);
    const card = root.querySelector<HTMLElement>('[data-quiz-card]')!;
    expect(card.querySelector('.taiwan-travel-quiz-prompt')).not.toBeNull();

    const optionButtons = card.querySelectorAll<HTMLButtonElement>(
      '[data-action="select"]',
    );
    expect(optionButtons.length).toBeGreaterThanOrEqual(2);
    for (const option of optionButtons) {
      expect(option.tagName).toBe('BUTTON');
      expect(option.type).toBe('button');
    }

    // No answer/feedback/correctness leak before commitment.
    expect(card.querySelector('.taiwan-travel-quiz-feedback')).toBeNull();
    expect(card.querySelector('.taiwan-travel-quiz-answer')).toBeNull();
    expect(card.querySelectorAll('[data-correct="true"]')).toHaveLength(0);
    expect(card.textContent).not.toContain('正解：');

    // Submit is disabled until a choice is made.
    const submit = card.querySelector<HTMLButtonElement>('[data-action="submit"]')!;
    expect(submit.disabled).toBe(true);

    // No evidence write before a full attempt completes.
    expect(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(LESSON_PROGRESS_KEY)).toBeNull();
  });

  it('reveals feedback and the source-backed answer only after commitment', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    initTaiwanTravelQuiz(root);

    const questions = buildTaiwanTravelQuestions(loadAllRenderableLessons());
    const first = questions[0];
    const optionButtons = root.querySelectorAll<HTMLButtonElement>(
      '[data-action="select"]',
    );
    const correct = [...optionButtons].find(
      (button) => button.textContent === first.answerJa,
    );
    correct!.click();
    const submit = root.querySelector<HTMLButtonElement>('[data-action="submit"]')!;
    expect(submit.disabled).toBe(false);
    submit.click();

    const card = root.querySelector<HTMLElement>('[data-quiz-card]')!;
    expect(card.querySelector('.taiwan-travel-quiz-feedback')).not.toBeNull();
    expect(card.querySelectorAll('[data-correct="true"]')).toHaveLength(1);
    expect(card.textContent).toContain(`正解：${first.answerJa}`);
    for (const option of card.querySelectorAll<HTMLButtonElement>('[data-action="select"]')) {
      expect(option.disabled).toBe(true);
    }
    // The next action exists and receives focus after submit.
    const next = card.querySelector<HTMLButtonElement>('[data-action="next"]')!;
    expect(document.activeElement).toBe(next);

    // A submitted answer is resumable and is not evidence of completion.
    expect(window.localStorage.getItem(TAIWAN_TRAVEL_QUIZ_ATTEMPT_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)).toBeNull();
  });

  it('advances through all 24 questions, shows 24問中 X問正解, and writes once', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);

    // The client records the completed attempt exactly once per attempt via
    // the isolated store; the spy proves the write-once contract without
    // relying on the host localStorage implementation.
    const recordSpy = vi.spyOn(
      TaiwanTravelAssessmentStore.prototype,
      'recordCompletedAttempt',
    );
    initTaiwanTravelQuiz(root);

    driveFullAttempt(root, true);

    const card = root.querySelector<HTMLElement>('[data-quiz-card]')!;
    expect(card.querySelector('.taiwan-travel-quiz-completion-title')).not.toBeNull();
    expect(card.textContent).toContain(`24問中 24問正解`);
    expect(root.querySelector('[data-quiz-progress]')?.textContent).toBe('24 / 24');
    expect(root.querySelector('[data-quiz-score]')?.textContent).toBe('正解 24 / 24');

    // Written exactly once for the attempt, with the completed score as the
    // max best score.
    expect(recordSpy).toHaveBeenCalledTimes(1);
    expect(recordSpy).toHaveBeenCalledWith(24);
    expect(
      JSON.parse(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)!),
    ).toEqual({ version: TAIWAN_TRAVEL_ASSESSMENT_VERSION, bestScore: 24 });
    expect(window.localStorage.getItem(TAIWAN_TRAVEL_QUIZ_ATTEMPT_KEY)).toBeNull();
    expect(window.localStorage.getItem(LESSON_PROGRESS_KEY)).toBeNull();
    recordSpy.mockRestore();
  });

  it('keeps unsaved answers and score when the quiz returns from the back-forward cache', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    const questions = buildTaiwanTravelQuestions(loadAllRenderableLessons());
    const cleanup = initTaiwanTravelQuiz(root);
    answerCorrectly(root, questions[0].answerJa);
    const saved = window.localStorage.getItem(TAIWAN_TRAVEL_QUIZ_ATTEMPT_KEY);
    expect(saved).not.toBeNull();

    const write = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });
    try {
      answerCorrectly(root, questions[1].answerJa);
      root.querySelectorAll<HTMLButtonElement>('[data-action="select"]')[questions[2].correctIndex].click();
      root.querySelector<HTMLButtonElement>('[data-action="submit"]')!.click();
      expect(window.localStorage.getItem(TAIWAN_TRAVEL_QUIZ_ATTEMPT_KEY)).toBe(saved);

      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));

      expect(root.querySelector('[data-quiz-progress]')?.textContent).toBe('3 / 24');
      expect(root.querySelector('[data-quiz-score]')?.textContent).toBe('正解 3 / 24');
      expect(root.querySelector('.taiwan-travel-quiz-prompt')?.textContent).toBe(questions[2].promptJa);
      expect(root.querySelector('.taiwan-travel-quiz-answer')?.textContent).toBe(`正解：${questions[2].answerJa}`);
    } finally {
      write.mockRestore();
      cleanup();
      root.remove();
    }
  });

  it('restores progress saved by another quiz instance while the page was cached', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    const otherRoot = createQuizRoot(payload.lessonIds as string[]);
    const first = buildTaiwanTravelQuestions(loadAllRenderableLessons())[0];
    const cleanup = initTaiwanTravelQuiz(root);
    const cleanupOther = initTaiwanTravelQuiz(otherRoot);
    try {
      answerCorrectly(otherRoot, first.answerJa);
      expect(root.querySelector('[data-quiz-progress]')?.textContent).toBe('0 / 24');

      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));

      expect(root.querySelector('[data-quiz-progress]')?.textContent).toBe('1 / 24');
      expect(root.querySelector('[data-quiz-score]')?.textContent).toBe('正解 1 / 24');
    } finally {
      cleanupOther();
      cleanup();
      otherRoot.remove();
      root.remove();
    }
  });

  it('shows the new best and reports a failed save when storage is full', () => {
    const previous = JSON.stringify({ version: TAIWAN_TRAVEL_ASSESSMENT_VERSION, bestScore: 7 });
    window.localStorage.setItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY, previous);
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    initTaiwanTravelQuiz(root);
    const write = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    try {
      driveFullAttempt(root, true);

      const card = root.querySelector('[data-quiz-card]')!;
      expect(card.textContent).toContain('24問中 24問正解');
      expect(card.textContent).toContain('ベストスコア 24 / 24');
      expect(card.textContent).toContain(
        'このブラウザにはベストスコアを保存できませんでした。このページでのみ反映されます。',
      );
      expect(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)).toBe(previous);
    } finally {
      write.mockRestore();
    }
  });

  it.each(['storage', 'pageshow', 'visibilitychange'] as const)(
    'refreshes only the completed best score on %s',
    (event) => {
      const payload = buildTaiwanTravelAssessmentPayload();
      const root = createQuizRoot(payload.lessonIds as string[]);
      const cleanup = initTaiwanTravelQuiz(root);

      try {
        driveFullAttempt(root, false);
        const best = root.querySelector('.taiwan-travel-quiz-completion-best');
        expect(best?.textContent).toBe('ベストスコア 0 / 24');
        new TaiwanTravelAssessmentStore().recordCompletedAttempt(24);

        if (event === 'storage') {
          window.dispatchEvent(new StorageEvent(event, {
            key: TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY,
            storageArea: window.localStorage,
          }));
        } else if (event === 'pageshow') {
          window.dispatchEvent(new Event(event));
        } else {
          const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
          try {
            document.dispatchEvent(new Event(event));
          } finally {
            visibility.mockRestore();
          }
        }

        expect(best?.textContent).toBe('ベストスコア 24 / 24');
        expect(root.querySelector('.taiwan-travel-quiz-completion-score')?.textContent).toBe('24問中 0問正解');
      } finally {
        cleanup();
        root.remove();
      }
    },
  );

  it('keeps the higher in-page best and warns on both attempts when storage writes fail', () => {
    const write = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    try {
      const payload = buildTaiwanTravelAssessmentPayload();
      const root = createQuizRoot(payload.lessonIds as string[]);
      initTaiwanTravelQuiz(root);

      const card = root.querySelector('[data-quiz-card]')!;
      driveFullAttempt(root, true);
      expect(card.textContent).toContain('24問中 24問正解');
      expect(card.textContent).toContain('ベストスコア 24 / 24');
      expect(card.querySelector('.taiwan-travel-quiz-completion-notice')).not.toBeNull();

      root.querySelector<HTMLButtonElement>('[data-action="restart"]')!.click();
      driveFullAttempt(root, false);
      expect(card.textContent).toContain('24問中 0問正解');
      expect(card.textContent).toContain('ベストスコア 24 / 24');
      expect(card.querySelector('.taiwan-travel-quiz-completion-notice')).not.toBeNull();
    } finally {
      write.mockRestore();
    }
  });

  it('records max best score across attempts and preserves it on restart', () => {
    const payload = buildTaiwanTravelAssessmentPayload();
    const root = createQuizRoot(payload.lessonIds as string[]);
    initTaiwanTravelQuiz(root);

    // First attempt: all wrong → best score 0.
    driveFullAttempt(root, false);
    expect(
      JSON.parse(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)!),
    ).toEqual({ version: TAIWAN_TRAVEL_ASSESSMENT_VERSION, bestScore: 0 });

    // Restart keeps the best score (0 is already stored).
    const restart = root.querySelector<HTMLButtonElement>('[data-action="restart"]')!;
    restart.click();
    expect(root.querySelector('.taiwan-travel-quiz-completion-title')).toBeNull();
    expect(root.querySelectorAll<HTMLButtonElement>('[data-action="select"]').length).toBeGreaterThanOrEqual(2);
    expect(
      JSON.parse(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)!),
    ).toEqual({ version: TAIWAN_TRAVEL_ASSESSMENT_VERSION, bestScore: 0 });

    // Second attempt: all correct → best score rises to 24, never decreases.
    driveFullAttempt(root, true);
    expect(
      JSON.parse(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)!),
    ).toEqual({ version: TAIWAN_TRAVEL_ASSESSMENT_VERSION, bestScore: 24 });
    expect(root.querySelector<HTMLElement>('[data-quiz-card]')!.textContent).toContain('ベストスコア 24 / 24');
  });

  it('fails safe on a malformed payload by showing the unavailable state', () => {
    const root = document.createElement('section');
    root.dataset.taiwanTravelQuiz = '';
    root.innerHTML =
      '<div data-quiz-card></div>' +
      `<script type="application/json" id="taiwan-travel-quiz-data">{not json</script>`;
    document.body.append(root);
    initTaiwanTravelQuiz(root);
    expect(root.querySelector('.taiwan-travel-quiz-unavailable')).not.toBeNull();
    expect(window.localStorage.getItem(TAIWAN_TRAVEL_ASSESSMENT_STORAGE_KEY)).toBeNull();
  });

  it('fails safe when the payload no longer matches the production lessons', () => {
    const root = createQuizRoot(['lesson-001', 'lesson-999']);
    initTaiwanTravelQuiz(root);
    expect(root.querySelector('.taiwan-travel-quiz-unavailable')).not.toBeNull();
  });
});
