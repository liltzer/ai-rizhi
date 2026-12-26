// Exercise the actual compositor, not just class names. Run with a static server.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:8786/';

// Read WebGL in the same task that draws it. Requesting preserveDrawingBuffer in
// the test would hide the browser's real behaviour when paused or restored.
function observeGalaxy(forceCPU) {
  const probe = (window.galaxyProbe = { batches: 0, maxStars: 0, images: 0, surfaces: 0 });
  const get = HTMLCanvasElement.prototype.getContext;
  const installed = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
    if (forceCPU && kind.includes('webgl')) return null;
    const ctx = get.call(this, kind, ...options);
    if (!ctx || this.id !== 'galaxy' || installed.has(ctx)) return ctx;
    installed.add(ctx);
    if (kind === '2d') {
      const original = ctx.drawImage.bind(ctx);
      ctx.drawImage = (...args) => {
        probe.images++;
        return original(...args);
      };
    } else if (kind.includes('webgl')) {
      const create = ctx.createTexture.bind(ctx);
      ctx.createTexture = () => {
        probe.images++;
        return create();
      };
      const draw = ctx.drawArrays.bind(ctx);
      ctx.drawArrays = (mode, first, count) => {
        draw(mode, first, count);
        if (mode === ctx.TRIANGLES) probe.surfaces++;
        if (mode !== ctx.POINTS || !count) return;
        probe.maxStars = Math.max(probe.maxStars, count);
        probe.batches++;
        if (probe.capture) {
          // Wait for all point passes, before the compositor clears the buffer.
          queueMicrotask(probe.capture);
          probe.capture = null;
        }
      };
    }
    return ctx;
  };
}

async function frame(page) {
  return page.locator('#galaxy').evaluate(
    (canvas) =>
      new Promise((resolve, reject) => {
        const guard = setTimeout(() => reject(Error('No WebGL star pass within 5s')), 5000);
        function capture() {
          clearTimeout(guard);
          const small = document.createElement('canvas');
          small.width = 240;
          small.height = 96;
          const ctx = small.getContext('2d');
          ctx.drawImage(canvas, 0, 0, small.width, small.height);
          const { data } = ctx.getImageData(0, 0, small.width, small.height);
          resolve(Array.from(data.filter((_, i) => i % 4 === 2)));
        }
        if (canvas.dataset.renderer === 'canvas2d') capture();
        else window.galaxyProbe.capture = capture;
      }),
  );
}

async function still(page, cpu, message) {
  const snapshot = () => (cpu ? frame(page) : page.evaluate(() => window.galaxyProbe.batches));
  const sample = await snapshot();
  await page.waitForTimeout(300);
  assert.deepEqual(await snapshot(), sample, message);
}

async function restoreContext(page) {
  // Skip this check only if a browser cannot simulate GPU loss.
  const supported = await page.locator('#galaxy').evaluate((canvas) => {
    const loss = canvas.getContext('webgl').getExtension('WEBGL_lose_context');
    if (!loss) return false;
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        setTimeout(() => loss.restoreContext(), 120);
      },
      { once: true },
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        window.galaxyProbe.restored = true;
      },
      { once: true },
    );
    loss.loseContext();
    return true;
  });
  if (!supported) return;
  await page.waitForFunction(() => window.galaxyProbe.restored);
  assert.ok(
    (await frame(page)).some((v) => v > 120),
    'GPU context restored without a black canvas',
  );
  console.log('PASS WebGL context loss and recovery');
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const errors = [];
  try {
    for (const mode of ['desktop', 'touch', 'fallback']) {
      const touch = mode === 'touch',
        cpu = mode === 'fallback';
      const page = await browser.newPage({
        viewport: touch ? { width: 390, height: 860 } : { width: 1440, height: 970 },
        hasTouch: touch,
        isMobile: touch,
      });
      page.setDefaultTimeout(15000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(observeGalaxy, cpu);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForSelector('.news-card');
      await page.waitForSelector(cpu ? '#galaxy[data-renderer=canvas2d]' : '#galaxy[data-renderer=webgl]');
      await page.waitForTimeout(650);
      const imageLayers = await page.locator('.cover.starlit').evaluate((cover) => {
        const visible = [cover, ...cover.children].filter((node) => node.getClientRects().length);
        return visible.some(
          (node) =>
            node.matches('img, video, #landscape, #wall-photo') ||
            [null, '::before', '::after'].some((pseudo) =>
              getComputedStyle(node, pseudo).backgroundImage.includes('url('),
            ),
        );
      });
      assert.equal(imageLayers, false, 'no image layer behind or over the stars');
      const before = await frame(page);
      assert.ok(before.filter((v) => v > 100).length > (cpu ? 5 : 150), mode + ' shows a luminous disc');
      await page.waitForTimeout(350);
      const current = await frame(page);
      assert.ok(current.filter((v, i) => v !== before[i]).length > 80, mode + ' animates real pixels');
      const cover = await page.locator('.cover').boundingBox();
      const channel = async (key) => {
        const actual = await page.evaluate(() => [
          document.querySelector('.tabs .active').dataset.view,
          document.querySelector('[aria-current="true"][data-channel]').dataset.channel,
          document.querySelector('[aria-pressed="true"][data-sky-jump]').dataset.skyJump,
          document.getElementById('articles').dataset.view,
        ]);
        assert.deepEqual(actual, [key, key, key, key]);
      };
      const ticks = page.locator('[data-sky-jump]');
      const views = await page
        .locator('.tabs [data-view]')
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.view));
      assert.deepEqual(await ticks.evaluateAll((nodes) => nodes.map((n) => n.dataset.skyJump)), views);
      assert.deepEqual(views, [
        'all',
        'ai',
        'world',
        'games',
        'films',
        'books',
        'discover',
        'tools',
        'income',
        'contests',
        'archive',
        'saved',
      ]);
      const checkButtons = async (buttons) => {
        // The tap ripple briefly extends the button's scrollWidth.
        await page.waitForFunction(() => !document.querySelector('.sky-rail .click-wave'));
        const clipped = await buttons.evaluateAll((nodes) =>
          nodes
            .filter((b) => {
              const box = b.getBoundingClientRect();
              const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
              return (
                box.left < 0 ||
                box.right > innerWidth ||
                b.scrollWidth > b.clientWidth + 1 ||
                !b.contains(hit)
              );
            })
            .map((b) => b.dataset.skyJump || b.dataset.explore || b.dataset.view),
        );
        assert.deepEqual(clipped, [], 'visible and tappable labels');
      };
      await checkButtons(ticks);
      if (!cpu) {
        for (const key of ['income', 'contests', 'all']) {
          const control = page.locator('[data-sky-jump="' + key + '"]');
          if (touch) await control.tap();
          else await control.click();
          await channel(key);
          if (key !== 'all') {
            assert.match(
              await page.locator('#list-title').innerText(),
              key === 'income' ? /变现/ : /比赛|赛事/,
            );
          }
        }
        assert.equal(await page.evaluate(() => scrollY), 0);
      }
      if (!touch) {
        await page.click('#sky-switch');
        assert.equal(await page.locator('#galaxy').isVisible(), false);
        await page.waitForTimeout(180);
        if (!cpu) await still(page, false, 'photo mode suspends the WebGL renderer');
        await page.click('#sky-switch');
        await page.waitForSelector('.cover.starlit #galaxy');
        await page.waitForTimeout(250);
        assert.notDeepEqual(await frame(page), current, 'motion resumed after switching from photos');
      }
      if (cpu) {
        await page.click('#sky-pause');
        await page.waitForTimeout(180);
        await still(page, true, '2D renderer respects pause');
        await page.click('#sky-pause');
        await page.click('[data-sky-jump=games]');
        await channel('games');
        console.log('PASS WebGL disabled: animated 2D, photo mode, pause, direct navigation');
      } else if (touch) {
        const client = await page.context().newCDPSession(page);
        const swipe = async (dx, dy, y = 0.36, cancel = false) => {
          const x = cover.x + cover.width * 0.54,
            top = cover.y + cover.height * y;
          const send = (type, i) =>
            client.send('Input.dispatchTouchEvent', {
              type,
              touchPoints: i == null ? [] : [{ x: x + (dx * i) / 10, y: top + (dy * i) / 10 }],
            });
          await send('touchStart', 0);
          for (let i = 1; i <= 10; i++) await send('touchMove', i);
          await send(cancel ? 'touchCancel' : 'touchEnd');
          await page.waitForTimeout(460);
        };
        await swipe(-105, 6);
        await channel('ai');
        await swipe(-105, 6, 0.36, true);
        await channel('ai');
        await swipe(108, 2, 0.57);
        await channel('all');
        await swipe(-184, 6);
        await channel('world');
        await page.tap('[data-sky-jump=saved]');
        await channel('saved');
        await page.tap('[data-sky-jump=all]');
        await channel('all');
        assert.equal(await page.evaluate(() => scrollY), 0);
        await swipe(2, -122);
        await channel('all');
        assert.ok(await page.evaluate(() => scrollY > 0));
        console.log('PASS touch swipe, cancel, swipe across labels and native vertical scroll');
      } else {
        await page.mouse.move(cover.x + cover.width * 0.18, cover.y + cover.height * 0.45);
        await page.waitForTimeout(360);
        const hover = await frame(page);
        // Local blue glow in an otherwise quiet area on the left.
        const brightness = (pixels) =>
          pixels.reduce(
            (sum, v, i) => sum + (Math.hypot((i % 240) - 43, Math.floor(i / 240) - 43) < 11 ? v : 0),
            0,
          );
        assert.ok(brightness(hover) > brightness(before) * 1.4, 'pointer affects the nearby dust');
        await page.click('#sky-pause');
        await page.waitForTimeout(150);
        await still(page, false, 'pause stops the scene');
        await page.click('#sky-pause');
        // During a long drag the label under the finger follows every reversal,
        // but a single reader update is dispatched only after release.
        await page.evaluate(() => {
          window.viewChanges = [];
          document.addEventListener('rizhi:view', (e) => window.viewChanges.push(e.detail));
        });
        const strip = await page.locator('#sky-channels').boundingBox();
        const pitch = strip.width / 5;
        const x = cover.x + cover.width * 0.68;
        const y = cover.y + cover.height * 0.36;
        await page.mouse.move(x, y);
        await page.mouse.down();
        const start = await frame(page);
        await page.mouse.move(x - pitch * 4, y, { steps: 10 });
        await page.waitForSelector('.selected[data-sky-jump=films]');
        const moved = await frame(page);
        assert.ok(
          moved.filter((v, i) => Math.abs(v - start[i]) > 20).length > 400,
          'scene moves before pointer release',
        );
        await channel('all');
        await page.mouse.move(x + pitch, y, { steps: 8 });
        await page.waitForSelector('.selected[data-sky-jump=saved]');
        await page.mouse.move(x - pitch * 3.2, y, { steps: 8 });
        await page.waitForSelector('.selected[data-sky-jump=games]');
        const target = await page.locator('#sky-channels [data-channel=games]').boundingBox();
        assert.ok(Math.abs(target.x + target.width / 2 - (strip.x + strip.width / 2 - pitch * 0.2)) < 2);
        assert.deepEqual(await page.evaluate(() => window.viewChanges), []);
        await page.mouse.up();
        await channel('games');
        assert.deepEqual(await page.evaluate(() => window.viewChanges), ['games']);
        await page.mouse.down();
        await page.mouse.move(x - pitch * 3.2 - 36, y);
        await page.mouse.up();
        await channel('films');
        await page.click('[data-sky-jump=archive]');
        await channel('archive');
        await page.keyboard.press('Home');
        await channel('all');
        assert.equal(await page.evaluate(() => scrollY), 0);
        console.log(
          'PASS live multi-channel drag, reversal, wraparound, one commit, flick and direct selection',
        );
        await restoreContext(page);
        await page.evaluate(() => window.scrollTo({ top: innerHeight, behavior: 'instant' }));
        await page.waitForTimeout(150);
        await still(page, false, 'offscreen galaxy stops rendering');
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await frame(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(230);
        await page.mouse.move(400, 300);
        await page.waitForTimeout(220);
        await still(page, false, 'system motion preference respected');
        const name = page.locator('[aria-current=true][data-channel]');
        const center = await name.boundingBox();
        await page.mouse.move(center.x + center.width * 0.5, center.y + center.height * 0.5);
        await page.mouse.down();
        await page.mouse.move(center.x - 76, center.y + center.height * 0.5, { steps: 8 });
        await page.mouse.up();
        await channel('ai');
        assert.equal(await page.evaluate(() => scrollY), 0, 'drag across a button does not fire its click');
        await name.press('ArrowLeft');
        await channel('all');
        await name.press('ArrowLeft');
        await channel('saved');
        await name.press('ArrowRight');
        await channel('all');
        console.log('PASS motion, hover, pause, reduced motion, drag across a name, keyboard wrap');
      }
      const probe = await page.evaluate(() => window.galaxyProbe);
      assert.equal(probe.images, 0, mode + ' uses neither textures nor canvas stamps');
      if (!cpu) {
        assert.ok(
          probe.surfaces > 0 && probe.batches > 1 && probe.maxStars >= 1000,
          mode + ' submits procedural sky and star vertices',
        );
        console.log('PASS', mode, 'WebGL points per largest draw', probe.maxStars, 'textures', probe.images);
        for (const width of touch ? [390, 320] : [1024, 768]) {
          await page.setViewportSize({ width, height: 960 });
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.waitForTimeout(200);
          await checkButtons(ticks);
          const topTabs = page.locator('.tabs [data-view]');
          assert.equal(await topTabs.count(), views.length);
          const line = await topTabs.evaluateAll(
            (nodes) => new Set(nodes.map((b) => b.getBoundingClientRect().top)).size,
          );
          assert.equal(line, 1, 'primary navigation is one swipeable row');
          for (const tab of await topTabs.all()) {
            await tab.evaluate((b) =>
              b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' }),
            );
            await checkButtons(tab);
          }
          await page.click('.all-sections');
          const sections = page.locator('#journal-sections [data-section-key]:visible');
          assert.deepEqual(
            await sections.evaluateAll((nodes) => nodes.map((n) => n.dataset.sectionKey)),
            views,
          );
          await checkButtons(sections);
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('#journal-sections').isVisible(), false);
          await page.click('#sky-directory');
          const links = page.locator('#sky-links [data-explore]:visible');
          assert.equal(await links.count(), views.length);
          await checkButtons(links);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
          await page.keyboard.press('Escape');
        }
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(
    e.message.slice(0, 600),
    e.stack.split('\n').filter((line) => line.includes('sky.cjs')),
  );
  process.exitCode = 1;
});
