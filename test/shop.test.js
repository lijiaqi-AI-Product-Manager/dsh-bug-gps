import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { withEnv } from './helpers.js';

let env;
before(async () => { env = await withEnv(); });
after(async () => { await env?.close(); });
async function shop(t, width = 1280) {
  const page = await env.browser.newPage({ viewport: { width, height: 840 }, isMobile: width < 600, hasTouch: width < 600 });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(env.url);
  return page;
}

for (const width of [320, 390, 768, 1280]) {
  test('shop fits a ' + width + 'px viewport with touch size controls and clear totals', async t => {
    const page = await shop(t, width);
    await page.getByRole('button', { name: 'Add Apple' }).click();
    await page.getByRole('button', { name: 'Add Banana' }).click();
    assert.equal(await page.evaluate(() => innerWidth), width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const small = await page.locator('button:visible, select:visible, summary:visible, nav a:visible').evaluateAll(items =>
      items.filter(node => node.getBoundingClientRect().height < 44 || node.getBoundingClientRect().width < 44).map(node => node.textContent));
    assert.deepEqual(small, []);
    assert.equal(await page.getByTestId('total').innerText(), '$30.00');
    assert.equal(await page.locator('#total').getAttribute('aria-live'), 'polite');
  });
}

test('shop search handles zero matches, clear restores the three original products', async t => {
  const page = await shop(t, 375);
  const search = page.getByRole('searchbox', { name: 'Search' });
  await search.fill('not sold here');
  assert.equal(await page.locator('#products button').count(), 0);
  assert.match(await page.locator('#result').innerText(), /no match/i);
  await search.fill('');
  assert.equal(await page.locator('#products button').count(), 3);
});

test('coupon feedback and subtotal expose the seeded discount bug without correcting it', async t => {
  const page = await shop(t);
  const button = name => page.getByRole('button', { name, exact: true }).click();
  const apply = async value => { await page.getByRole('textbox', { name: 'Coupon' }).fill(value); await button('Apply coupon'); };
  await button('Add Apple');
  await button('Add Banana');
  await apply('x');
  assert.match(await page.locator('#discount').innerText(), /invalid/i);
  await apply('save10');
  assert.match(await page.locator('#discount').innerText(), /10%/);
  await button('Remove Apple');
  assert.equal(await page.getByTestId('subtotal').innerText(), '$20.00');
  assert.equal(await page.getByTestId('total').innerText(), '$17.00');
});

test('active page and theme survive navigation without external dependencies', async t => {
  const page = await shop(t);
  const external = [];
  page.on('request', r => { if (!r.url().startsWith(env.url)) external.push(r.url()); });
  await page.getByRole('checkbox', { name: 'Dark mode' }).check();
  await page.getByRole('link', { name: 'About' }).click();
  await page.getByRole('heading', { name: 'About' }).waitFor();
  assert.equal(await page.locator('nav [aria-current=page]').innerText(), 'About');
  await page.reload();
  assert.equal(await page.getByRole('checkbox', { name: 'Dark mode' }).isChecked(), true);
  await page.getByRole('link', { name: 'Shop' }).click();
  await page.getByRole('heading', { name: 'Shop' }).waitFor();
  assert.deepEqual(external, []);
});
