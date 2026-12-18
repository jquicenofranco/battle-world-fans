// SPDX-License-Identifier: AGPL-3.0-or-later
// Navegación sin gestos en móvil: el hito llega de frente y sin quedar bajo el panel, el mando en pantalla gira
// e inclina sin gestos, y un pellizco que empieza sobre un rótulo es del globo (antes ampliaba la página).
// La matemática de la órbita está en tests/unit/camera.test.ts.
import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });
test.skip(({ browserName }) => browserName !== 'chromium', 'globo por software y toques por CDP');

type G = { getView(): { alt: number; heading: number; pitch: number }; focus: unknown };
const view = (page: Page) =>
  page.evaluate(() => (window as unknown as { __globe: G }).__globe.getView());

test('móvil: el hito llega de frente y el mando gira, inclina y deja pellizcar sobre el rótulo', async ({
  page,
  context,
}) => {
  test.slow();
  await page.goto('/lugares/fortaleza-de-doomgard?3d=forzar&calidad=minimo');
  const pad = page.getByRole('group', { name: 'Mover la vista' });
  await expect(pad).toBeVisible({ timeout: 60_000 });
  // llegada: encuadre de frente, siguiendo al hito
  await page.waitForFunction(() => (window as unknown as { __globe?: G }).__globe?.focus, null, {
    timeout: 60_000,
  });
  expect((await view(page)).pitch).toBeGreaterThan(50);
  // el mando cabe encima del panel y no desborda la página
  const box = (await pad.boundingBox()) as { x: number; y: number; width: number; height: number };
  const panel = (await page.locator('.panel').boundingBox()) as { y: number };
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(panel.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);

  await page.getByRole('button', { name: 'Girar a la derecha' }).tap();
  await expect.poll(async () => (await view(page)).heading, { timeout: 15_000 }).toBeCloseTo(15, 0);

  // «3D» alterna de frente ↔ desde arriba
  const tilt = page.getByRole('button', { name: 'Ver en 3D, de frente' });
  await tilt.tap();
  await expect.poll(async () => (await view(page)).pitch, { timeout: 15_000 }).toBeLessThan(10);

  // desde arriba el rótulo queda encima del castillo: un pellizco ahí acerca el globo, no la página
  const label = (await page
    .locator('.globe-label:visible', { hasText: 'Doomgard' })
    .first()
    .boundingBox()) as { x: number; y: number; width: number; height: number };
  const [x, y] = [label.x + label.width / 2, label.y + label.height / 2];
  expect(y).toBeLessThan(panel.y - 60); // el castillo, y su rótulo, siguen en el hueco libre
  const before = (await view(page)).alt;
  const cdp = await context.newCDPSession(page);
  const pts = (d: number) => [
    { x: x - d, y, id: 0 },
    { x: x + d, y, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(8) });
  for (let d = 12; d <= 110; d += 7) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
    // un fotograma por paso: por software y con la suite en paralelo el globo dibuja muy despacio
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(async () => (await view(page)).alt, { timeout: 15_000 })
    .toBeLessThan(before * 0.9);
  expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);

  await tilt.tap();
  await expect.poll(async () => (await view(page)).pitch, { timeout: 15_000 }).toBeGreaterThan(50);
});

test('vista de horizonte: E y Q giran sin dejar de mirar al horizonte', async ({ page }) => {
  test.slow();
  // a 1,6 km sobre los tejados de Doomstadt, casi horizontal
  await page.goto('/acerca?3d=forzar&calidad=minimo#4.4000,0.0000,5200,0.0,81.0');
  await page.waitForFunction(() => (window as unknown as { __globe?: G }).__globe, null, {
    timeout: 60_000,
  });
  const start = await view(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('e'); // seguidas: no se pierde ningún paso
  await expect.poll(async () => (await view(page)).heading, { timeout: 15_000 }).toBeCloseTo(45, 0);
  const after = await view(page);
  expect(after.pitch).toBeCloseTo(start.pitch, 0);
  expect(after.alt).toBeCloseTo(start.alt, -1);
  await page.keyboard.press('q');
  await expect.poll(async () => (await view(page)).heading, { timeout: 15_000 }).toBeCloseTo(30, 0);
  expect((await view(page)).pitch).toBeCloseTo(start.pitch, 0);
});
