import { expect, test, type Page } from '@playwright/test';

const atRest = (page: Page) => page.waitForTimeout(900);
const trail = (page: Page) => page.locator('#trail');
const focused = (page: Page) => page.locator('.card[data-focus="true"]').first();
const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};

/** Pinches at a point, one step per frame, the way Chrome reports it. */
const pinchAt = (page: Page, x: number, y: number, delta: number, times: number) =>
  page.evaluate(
    async ([clientX, clientY, deltaY, count]) => {
      for (let i = 0; i < count; i++) {
        const target = document.elementFromPoint(clientX, clientY) ?? document.body;
        target.dispatchEvent(
          new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, clientX, clientY, deltaY }),
        );
        await new Promise(requestAnimationFrame);
      }
    },
    [x, y, delta, times] as const,
  );

const middleOf = async (page: Page, id: string): Promise<[number, number]> => {
  const box = await page.locator(`[data-id="${id}"]`).boundingBox();
  if (!box) throw new Error(`Card ${id} is not on screen`);
  return [box.x + box.width / 2, box.y + box.height / 2];
};

test('a pinch opens the card under the pointer, not one visited earlier', async ({ page }) => {
  await page.goto('/');
  // Visit "The heart refills", the third card inside Heartbeat, and leave again.
  await press(page, 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  await atRest(page);
  await expect(focused(page)).toHaveAttribute('data-id', '0.0.2');
  const [x, y] = await middleOf(page, '0.0.0');
  await press(page, 'Escape');
  await atRest(page);
  await page.mouse.move(x, y);
  await atRest(page);
  await pinchAt(page, x, y, -5, 37);
  await atRest(page);
  await expect(trail(page)).toHaveText(/The valves close$/);
});

test('a pinch goes by the pointer, also after the arrow keys chose another card', async ({ page }) => {
  await page.goto('/');
  await press(page, 'ArrowDown', 'Enter');
  await atRest(page);
  const [x, y] = await middleOf(page, '0.0.0');
  await page.mouse.move(x, y);
  await press(page, 'ArrowDown', 'ArrowDown');
  await atRest(page);
  await expect(focused(page)).toHaveAttribute('data-id', '0.0.2');
  // The cards moved, so look up what is under the resting pointer now.
  const under = await page.evaluate(
    ([left, top]) => document.elementFromPoint(left, top)?.closest<HTMLElement>('.card')?.dataset.id,
    [x, y] as const,
  );
  expect(under).not.toBe('0.0.2');
  await pinchAt(page, x, y, -5, 14);
  await atRest(page);
  await expect(focused(page)).toHaveAttribute('data-id', under ?? '');
});

test('pinching in, halfway out and in again keeps the card you were in', async ({ page }) => {
  await page.goto('/');
  await press(page, 'ArrowDown', 'Enter');
  await atRest(page);
  const [x, y] = await middleOf(page, '0.0.1');
  await page.mouse.move(x, y);
  await atRest(page);
  await pinchAt(page, x, y, -5, 19);
  await pinchAt(page, x, y, 5, 12);
  await pinchAt(page, x, y, -5, 12);
  await atRest(page);
  await expect(trail(page)).toHaveText(/Blood is pushed out$/);
});

test('a small pinch just after following a link stays where the cards are', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await atRest(page);
  const link = page.getByRole('button', { name: 'Go to Eggs and melted butter' });
  await link.click();
  await page.evaluate(() => {
    const { left, top, width } = (document.getElementById('stage') as HTMLElement).getBoundingClientRect();
    document
      .getElementById('stage')
      ?.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: 2,
          clientX: left + width / 2,
          clientY: top + 300,
        }),
      );
  });
  await page.waitForTimeout(1500);
  await expect(trail(page)).toHaveText(/Ingredients$/);
  await expect(focused(page).locator('.card-title').first()).toHaveText('Butter');
  // Back at the start of the link, so there is nothing to return to.
  await expect(page.locator('#status')).not.toHaveText(/Escape returns/);
});

const controls: Record<string, (page: Page) => Promise<void>> = {
  'opening Feel with the mouse': (page) => page.locator('summary').click(),
  'opening Feel with the keyboard': async (page) => {
    await page.locator('summary').focus();
    await press(page, 'Enter');
  },
  'dragging a slider in Feel': async (page) => {
    await page.locator('summary').click();
    const box = await page.locator('#controls input').first().boundingBox();
    if (!box) throw new Error('No slider');
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + box.height / 2);
    await page.mouse.up();
  },
  'Reset in Feel': async (page) => {
    await page.locator('summary').click();
    await page.getByRole('button', { name: 'Reset' }).click();
  },
  'Debug with the mouse': (page) => page.getByRole('button', { name: 'Debug' }).click(),
  'Debug with the keyboard': async (page) => {
    await page.getByRole('button', { name: 'Debug' }).focus();
    await press(page, 'Enter');
  },
};
for (const [name, use] of Object.entries(controls)) {
  test(`the arrow keys and Escape still move the cards after ${name}`, async ({ page }) => {
    await page.goto('/');
    await press(page, 'ArrowDown', 'Enter');
    await atRest(page);
    await use(page);
    await press(page, 'ArrowDown');
    await expect(focused(page)).toHaveAttribute('data-id', '0.0.0');
    await press(page, 'Escape');
    await expect(trail(page)).toHaveText('One second');
  });
}

for (const name of ['opening Feel with the mouse', 'dragging a slider in Feel', 'Debug with the mouse']) {
  test(`Enter still opens a card after ${name}`, async ({ page }) => {
    await page.goto('/');
    await controls[name]?.(page);
    await press(page, 'ArrowDown', 'Enter');
    await expect(trail(page)).toHaveText(/Heartbeat$/);
  });
}

test('a slider still listens to the arrow keys when it was reached with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.locator('summary').click();
  const slider = page.locator('#controls input').first();
  await slider.focus();
  const before = Number(await slider.inputValue());
  await press(page, 'ArrowRight');
  expect(Number(await slider.inputValue())).toBeGreaterThan(before);
});

test('clicking the title of the card you are in opens nothing', async ({ page }) => {
  await page.goto('/');
  await press(page, 'ArrowDown', 'Enter');
  await atRest(page);
  await page.locator('[data-id="0.0"] .card-title').first().click();
  await atRest(page);
  await expect(trail(page)).toHaveText(/Heartbeat$/);
});

test('Enter right after loading opens the first card', async ({ page }) => {
  await page.goto('/');
  await press(page, 'Enter');
  await expect(trail(page)).toHaveText(/Heartbeat$/);
});
