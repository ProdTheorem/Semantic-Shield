import { expect, test, type Page } from '@playwright/test';

/**
 * Breaks a content file on its way to the browser, so nothing broken is ever saved in content/.
 * The files are built into the script as text, so the text is changed there.
 */
async function breakFile(page: Page, from: string, to: string): Promise<() => boolean> {
  let broke = false;
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    broke ||= body.includes(from);
    await route.fulfill({ response, body: body.replace(from, () => to) });
  });
  return () => broke;
}

const PANCAKES = '"title": "Swedish pancakes",';
const cases = [
  { what: 'text that is not JSON', to: '"title": "Swedish pancakes",,', says: 'not valid JSON' },
  { what: 'a misspelled field', to: `${PANCAKES} "childern": [],`, says: 'did you mean children?' },
];

for (const { what, to, says } of cases) {
  test(`a file with ${what} is named and the other topics still work`, async ({ page }) => {
    const logged: string[] = [];
    page.on('console', (message) => message.type() === 'error' && logged.push(message.text()));
    const broke = await breakFile(page, PANCAKES, to);
    await page.goto('/?topic=one-second&view=list');
    expect(broke()).toBe(true);

    const problems = page.getByRole('alert');
    await expect(problems).toContainText('content/swedish-pancakes.json');
    await expect(problems).toContainText(says);
    expect(logged.join('\n')).toContain('content/swedish-pancakes.json');
    await expect(page.locator('#topic')).toHaveValue('one-second');
    await expect(page.locator('#stage')).toContainText('One second');

    // The notice can be put away, and the cards still answer the keys.
    await problems.getByRole('button', { name: 'Close' }).click();
    await expect(problems).toBeHidden();
    await expect(page.locator('#trail button')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('#trail button')).toHaveCount(1);
  });
}

test('asking for the broken topic says so', async ({ page }) => {
  await breakFile(page, PANCAKES, `${PANCAKES},`);
  await page.goto('/?topic=swedish-pancakes&view=list');
  await expect(page.getByRole('alert')).toContainText(
    'content/swedish-pancakes.json is broken, so another topic is shown.',
  );
});

test('with sound files there is no notice', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await expect(page.locator('#problems')).toBeHidden();
});
