import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Every move is instant, so nothing here depends on the speed of the machine.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const card = (title: string, children: unknown[] = []) => ({ title, summary: 'A summary.', detail: 'A detail.', children });
const tea = JSON.stringify(card('Tea', [card('Boil the water'), card('Let it steep')]), null, 2);
const answer = `Here is your topic:\n\n\`\`\`json\n${tea}\n\`\`\`\n\n| Card | Claim |\n|---|---|\n| Tea | none |\n`;

const panel = (page: Page) => page.getByRole('dialog', { name: 'A topic of your own' });
const box = (page: Page) => panel(page).getByLabel('The whole answer is fine.');
const problem = (page: Page) => panel(page).getByRole('alert');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name });
const focused = (page: Page) => page.locator('.card[data-focus="true"] .card-title').first();
const menu = (page: Page) => page.locator('#topic option').allTextContents();

const openPanel = async (page: Page): Promise<void> => {
  await page.locator('#topic').selectOption('Your own…');
  await expect(panel(page)).toBeVisible();
};
const add = async (page: Page, text: string): Promise<void> => {
  await openPanel(page);
  await box(page).fill(text);
  await button(page, 'Explore it').click();
};
/** Drops a file on whatever is in the middle of the page. */
const drop = (page: Page, name: string, text: string) =>
  page.evaluate(
    ([fileName, content]) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([content ?? ''], fileName ?? ''));
      const target = document.elementFromPoint(640, 400) ?? document.body;
      for (const type of ['dragover', 'drop']) {
        const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        // Otherwise the browser would leave the page and open the file.
        if (!event.defaultPrevented) throw new Error(`${type} was not taken`);
      }
    },
    [name, text],
  );

/** The arrows, Enter, Escape and a pinch all move between the cards. */
const expectKeysAndPinch = async (page: Page, title: string, first: string): Promise<void> => {
  await page.keyboard.press('ArrowDown');
  await expect(focused(page)).toHaveText(first);
  await page.keyboard.press('Enter');
  await expect(page.locator('#trail')).toHaveText(`${title}  /  ${first}`);
  await page.keyboard.press('Escape');
  await expect(page.locator('#trail')).toHaveText(title);
  await page.mouse.move(640, 300);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect(page.locator('#trail button')).toHaveCount(1);
};

test('a pasted answer opens as a topic, stays after a reload and can be removed', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  const before = await menu(page);
  expect(before.at(-1)).toBe('Your own…');
  await add(page, answer);
  await expect(page.locator('#trail')).toHaveText('Tea');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('#problems')).toBeHidden();
  expect(await menu(page)).toEqual([...before.slice(0, -1), 'Tea', 'Your own…']);
  await expectKeysAndPinch(page, 'Tea', 'Boil the water');

  await page.reload();
  await expect(page.locator('#stage')).toContainText('Let it steep');
  await expect(page.locator('#topic option:checked')).toHaveText('Tea');

  await openPanel(page);
  await button(page, 'Remove Tea').click();
  await button(page, 'Remove for good? Tea').click();
  await expect(page.locator('#trail')).toHaveText('Movies and books');
  expect(await menu(page)).toEqual(before);
  await page.reload();
  expect(await menu(page)).toEqual(before);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('own-topic')))).toEqual([]);
});

test('a topic that is not on screen is removed without leaving the page', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await add(page, tea);
  await expect(page.locator('#trail')).toHaveText('Tea');
  await page.goto('/?topic=swedish-pancakes&view=list');
  await openPanel(page);
  await button(page, 'Remove Tea').click();
  // Moving on takes the question back.
  await box(page).focus();
  await expect(button(page, 'Remove Tea')).toHaveText('Remove');
  await button(page, 'Remove Tea').click();
  await button(page, 'Remove for good? Tea').click();
  await expect(panel(page)).not.toContainText('In this browser');
  await button(page, 'Close').click();
  expect(await menu(page)).not.toContain('Tea');
  await expect(page.locator('#trail')).toHaveText('Swedish pancakes');
  await page.keyboard.press('ArrowDown');
  await expect(focused(page)).toHaveText('Ingredients');
});

test('a mistake is shown beside the text, on its line, and can be corrected there', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?topic=one-second&view=list');
  const wrong = answer.replace('"summary": "A summary.",', '"summary": "A summary.",,');
  await add(page, wrong);
  await expect(problem(page)).toHaveText('not valid JSON: line 6: a comma too many');
  await expect(box(page)).toHaveValue(wrong);
  await expect(box(page)).toBeFocused();
  const selected = await box(page).evaluate((area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd));
  expect(selected).toBe('  "summary": "A summary.",,');

  await box(page).fill(answer.replace('"detail"', '"detial"'));
  await button(page, 'Explore it').click();
  await expect(problem(page)).toHaveText('Card 0 ("Tea"): unknown field "detial" (did you mean detail?)');
  await button(page, 'Copy the problem').click();
  await expect(panel(page).getByText('Copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('unknown field "detial" (did you mean detail?)');

  await box(page).fill(answer);
  await button(page, 'Explore it').click();
  await expect(page.locator('#trail')).toHaveText('Tea');
});

test('the prompt is copied with the subject in it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?topic=one-second&view=list');
  await openPanel(page);
  await expect(panel(page)).toContainText('Nothing you write or paste here is sent anywhere.');
  await button(page, 'Copy the prompt').click();
  await expect(panel(page).getByText('Write a subject first.')).toBeVisible();
  await page.keyboard.type('The history of tea');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByText('Copied.')).toBeVisible();
  const written = /^```text\n(.*?)^```$/ms.exec(readFileSync('docs/prompts/new-topic.md', 'utf8'))?.[1];
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(written?.replace('[SUBJECT]', 'The history of tea'));
});

test('without permission to copy, the text is there to copy by hand', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await page.goto('/?topic=one-second&view=list');
  await openPanel(page);
  await expect(panel(page).getByRole('textbox', { name: 'Text to copy' })).toHaveCount(0);
  await page.keyboard.type('Tea');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('textbox', { name: 'Text to copy' })).toHaveValue(/about: Tea\n/);
  await expect(panel(page).getByRole('textbox', { name: 'Text to copy' })).toBeFocused();
});

test('a file dropped on the page opens, and a broken one opens the panel', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await drop(page, 'tea.json', tea.replace('"title": "Tea",', '"title": "Tea"'));
  await expect(problem(page)).toHaveText('not valid JSON: line 2: a comma is missing at the end');
  await expect(box(page)).toHaveValue(/"title": "Tea"\n/);
  await drop(page, 'big.json', ' '.repeat(500_001));
  await expect(problem(page)).toHaveText('This is 501 KB, and a topic can be at most 500 KB.');
  await drop(page, 'tea.json', tea);
  await expect(page.locator('#trail')).toHaveText('Tea');
  await expect(page.locator('html')).not.toHaveClass(/file-over/);
  await expectKeysAndPinch(page, 'Tea', 'Boil the water');
});

test('HTML in a topic is shown as text, everywhere it appears', async ({ page }) => {
  const errors: string[] = [];
  page.on('dialog', (dialog) => {
    errors.push(dialog.message());
    void dialog.dismiss();
  });
  const evil = '<img src=x onerror=alert(1)>';
  const inner = {
    title: evil, label: '<b>x</b>', summary: evil, detail: evil, key: evil, source: evil, kind: 'idea',
    measures: [{ name: '<b>x</b>', value: 1, label: '<b>x</b>' }, { name: 'y', value: 0.5, label: 'y' }],
  };
  await page.goto('/?topic=one-second&view=list');
  await add(page, JSON.stringify({ ...card(evil, [inner, { ...card('Other'), links: [evil] }]) }));
  await expect(page.locator('#trail')).toHaveText(evil);
  for (const key of ['ArrowDown', 'Enter', 'Escape', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
  await expect(page.locator('#links')).toContainText(evil);
  await openPanel(page);
  await expect(panel(page).getByRole('listitem')).toContainText(evil);
  // A mistake quotes the title too.
  await box(page).fill(JSON.stringify({ title: evil, [evil]: 1 }));
  await button(page, 'Explore it').click();
  await expect(problem(page)).toContainText(`unknown field "${evil}"`);
  await expect(page.locator('img, #stage b')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('keys and pinches in the panel stay there, and work on the cards again after it', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await openPanel(page);
  await box(page).click();
  await page.keyboard.type('one\ntwo d');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('!');
  await expect(box(page)).toHaveValue('one!\ntwo d');
  await panel(page).getByRole('heading', { name: 'A topic of your own' }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('d');
  // To the panel, and to the dimmed page beside it. Sent by hand, so the browser does not zoom the page.
  await panel(page).evaluate((element) => {
    for (const clientX of [640, 300]) {
      element.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, clientX, clientY: 300, bubbles: true }));
    }
  });
  await expect(page.locator('#trail')).toHaveText('One second');
  await expect(page.locator('.card[data-focus="true"]')).toHaveAttribute('data-id', '0');
  await expect(page.locator('#debug-overlay')).toHaveCount(0);

  // What was typed is still there after Escape.
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await openPanel(page);
  await expect(box(page)).toHaveValue('one!\ntwo d');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('#topic option:checked')).toHaveText('One second');

  // A key in the very moment after closing counts too, before the browser reports the closing.
  await openPanel(page);
  await panel(page).evaluate((element) => {
    element.querySelector<HTMLElement>('.own-close')?.click();
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
  await expect(page.locator('.card[data-focus="true"]')).toHaveAttribute('data-id', '0.0');
  await page.reload();
  const first = await page.locator('[data-id="0.0"] .card-title').textContent();
  await expectKeysAndPinch(page, 'One second', first ?? '');
});

test('a panel opened again at once keeps the focus, and Escape closes it', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await openPanel(page);
  // Closed and opened in one go, so the browser reports the closing only after the opening.
  await panel(page).evaluate(
    (element) =>
      new Promise<void>((done) => {
        element.addEventListener('close', () => done(), { once: true });
        element.querySelector<HTMLElement>('.own-close')?.click();
        const picker = document.querySelector<HTMLSelectElement>('#topic');
        if (!picker) return;
        picker.value = '/own';
        picker.dispatchEvent(new Event('change'));
      }),
  );
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByLabel('What should it be about?')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
});

test('a browser that keeps nothing says so, and the page goes on working', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/?topic=one-second&view=list');
  await add(page, tea);
  await expect(problem(page)).toHaveText('This browser has no room for the topic, or does not let the page keep anything.');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await page.locator('#controls').evaluate((element) => {
    const slider = element.querySelector<HTMLInputElement>('input');
    slider?.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('button')?.click();
  });
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.card[data-focus="true"]')).toHaveAttribute('data-id', '0.0');
  expect(errors).toEqual([]);
});

test('an address with a topic from another browser says why another is shown', async ({ page }) => {
  await page.goto('/?topic=own-4&view=list');
  await expect(page.locator('#problems')).toContainText('only in the browser where it was added');
  await expect(page.locator('#trail')).toHaveText('Movies and books');
});

test('a title of full length keeps the header in one piece, and the panel fits small windows', async ({ page }) => {
  const long = 'Wide words widen menus with more wideness'.slice(0, 40);
  await page.goto('/?topic=one-second&view=list');
  await add(page, JSON.stringify(card(long, [card(long), card('Other')])));
  await expect(page.locator('#trail')).toHaveText(long);
  for (const [width, height] of [[1280, 800], [640, 400]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const debug = await page.locator('#debug').boundingBox();
    expect((debug?.x ?? Infinity) + (debug?.width ?? 0)).toBeLessThanOrEqual(width);
    await openPanel(page);
    const edge = await panel(page).boundingBox();
    expect(edge?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((edge?.y ?? 0) + (edge?.height ?? Infinity)).toBeLessThanOrEqual(height);
    await button(page, 'Explore it').scrollIntoViewIfNeeded();
    await expect(button(page, 'Explore it')).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
  }
});
