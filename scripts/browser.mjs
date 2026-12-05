import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { devices } from "playwright";
import { testHost, testBrowser } from "./harness.mjs";
import { makeSession } from "../demo/data.js";
const host = await testHost(),
  browser = await testBrowser();
try {
  const page = await browser.newPage({
      viewport: { width: 1600, height: 1500 },
      deviceScaleFactor: 1,
    }),
    errors = [],
    uploads = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() !== "GET") uploads.push(r.url());
  });
  await page.goto(host.base, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.marketReplay?.frame.processed > 0);
  const go = async (route) => {
    await page.locator(`nav a[href="#${route}"]`).click();
    await page.waitForFunction(
      (r) => document.querySelector("#page").dataset.route === r,
      route,
    );
    await page.evaluate(() => scrollTo(0, 0));
  };
  assert.equal(await page.locator(".stat").count(), 6);
  assert.ok(
    await page.evaluate(() => marketReplay.frame.observations.length >= 2),
  );
  const initial = await page.evaluate(() => marketReplay.cursor);
  await page.locator("#start").click();
  assert.equal(await page.evaluate(() => marketReplay.frame.volume), 0);
  assert.equal(await page.locator("#chart-price").innerText(), "—");
  await page.evaluate((t) => marketReplay.seek(t), initial);
  await page.locator("#next").click();
  assert.ok((await page.evaluate(() => marketReplay.cursor)) > initial);
  await page.locator("#back").click();
  assert.equal(await page.evaluate(() => marketReplay.cursor), initial);
  await page.locator("#play").click();
  await page.waitForTimeout(300);
  await page.locator("#play").click();
  assert.ok((await page.evaluate(() => marketReplay.cursor)) > initial);
  await page.locator("#interval").selectOption("1000");
  assert.ok((await page.evaluate(() => marketReplay.frame.bars.length)) > 100);
  await page.locator("#interval").selectOption("5000");
  await page.locator("#supertrend").check();
  await page.locator("#heat").uncheck();
  await page.locator("#heat").check();
  await page.locator("#pin-reference").click();
  assert.ok(
    (await page.locator("#notebook").innerText()).includes("Reference"),
  );
  await page.locator("#note-open").click();
  await page
    .locator("#note-text")
    .fill("Watch the current spread before entry.");
  await page.locator("#note-save").click();
  assert.ok(
    (await page.locator("#notebook").innerText()).includes(
      "Watch the current spread",
    ),
  );
  await go("review");
  assert.ok(
    (await page.locator("#route-detail").innerText()).includes(
      "Not yet observed",
    ),
  );
  await page.locator("#train").click();
  assert.equal(await page.locator("#play").isDisabled(), true);
  assert.equal(await page.locator("#scrub").isDisabled(), true);
  const before = await page.evaluate(() => marketReplay.cursor);
  assert.equal(await page.evaluate(() => marketReplay.frame.journal.length), 0);
  assert.ok(
    await page.evaluate(() =>
      marketReplay.packet.evidence.every(
        (e) => e.ts <= marketReplay.training.cutoff,
      ),
    ),
  );
  assert.ok(
    !(await page.locator("#recording-label").innerText()).includes("failed"),
  );
  await page.evaluate(() => marketReplay.seek(marketReplay.engine.end));
  assert.equal(await page.evaluate(() => marketReplay.cursor), before);
  const d = page.waitForEvent("download");
  await page.locator("#export").click();
  const download = await d;
  const stream = await download.createReadStream();
  let exported = "";
  for await (const chunk of stream) exported += chunk.toString();
  const blindExport = JSON.parse(exported);
  assert.equal(blindExport.mode, "blind");
  assert.equal(blindExport.journal.length, 0);
  assert.equal(blindExport.bookmarks.length, 0);
  assert.equal(blindExport.reference, null);
  assert.ok(blindExport.evidence.every((e) => e.ts <= before));
  assert.equal(download.suggestedFilename(), "malkari-market-review.json");
  if (!process.env.DEMO_URL) {
    mkdirSync("demo/shots", { recursive: true });
    await page.locator("#toast").evaluate((el) => el.classList.remove("show"));
    await page.waitForTimeout(250);
    await page.screenshot({ path: "demo/shots/training.png" });
  }
  await page.locator("#training-action").click();
  await page.locator("#commit").click();
  assert.ok((await page.locator("#decision-error").innerText()).includes("15"));
  await page
    .locator("#reason")
    .fill("Wait until the spread normalizes and the displayed depth recovers.");
  await page.locator("#decision").selectOption("wait");
  await page.locator("#commit").click();
  assert.equal(await page.evaluate(() => marketReplay.training.revealed), true);
  assert.ok(
    await page.evaluate(() => marketReplay.frame.journal[0].exitPrice > 0),
  );
  assert.equal(await page.locator("#play").isDisabled(), false);
  await go("integrity");
  await page.locator("#session").selectOption("discontinuity");
  await page.evaluate(() =>
    marketReplay.seek(marketReplay.engine.start + 148000),
  );
  assert.equal(await page.evaluate(() => marketReplay.frame.bookValid), false);
  assert.ok(
    (await page.locator("#depth").innerText()).includes(
      "No current valid snapshot",
    ),
  );
  if (!process.env.DEMO_URL)
    await page.screenshot({ path: "demo/shots/integrity.png" });
  await page.evaluate(() =>
    marketReplay.seek(marketReplay.engine.start + 154000),
  );
  assert.equal(await page.evaluate(() => marketReplay.frame.bookValid), true);
  await page.locator("#import-open").click();
  const old = await page.evaluate(() => marketReplay.engine.exportSession().id);
  await page.locator("#import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":2}'),
  });
  await page.waitForFunction(
    () => document.querySelector("#import-error").textContent.length > 0,
  );
  assert.equal(
    await page.evaluate(() => marketReplay.engine.exportSession().id),
    old,
  );
  const local = makeSession("recovery");
  local.synthetic = false;
  local.name = 'Local <img src=x onerror="window.INJECTED=1">';
  await page.locator("#import-file").setInputFiles({
    name: "local.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(local)),
  });
  await page.waitForFunction(
    () =>
      document.querySelector("#source-badge").textContent === "LOCAL IMPORT",
  );
  assert.equal(await page.evaluate(() => window.INJECTED), undefined);
  assert.deepEqual(uploads, []);
  // Exercise the real HTTP UI contract with a controlled local-model response, not a generated demo narrative.
  await page.locator("#session").selectOption("breakout");
  await page.route("**/api/review", async (r) => {
    const packet = r.request().postDataJSON();
    assert.ok(packet.evidence.every((e) => e.ts <= packet.cutoff));
    await r.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        summary: "Test model response, not a public demo asset.",
        findings: [
          {
            text: "The recorded spread increased.",
            evidenceIds: [packet.evidence[0].id],
          },
        ],
      }),
    });
  });
  await page.locator("#ai-review").click();
  await page.waitForFunction(() =>
    document
      .querySelector("#ai-result")
      .textContent.includes("Test model response"),
  );
  assert.ok((await page.locator(".ai-cite").count()) > 0);
  await page.evaluate(() =>
    marketReplay.seek(marketReplay.engine.start + 181000),
  );
  assert.equal(await page.locator("#ai-result").innerText(), "");
  await page.unroute("**/api/review");
  if (!process.env.DEMO_URL) {
    await page.locator("#session").selectOption("breakout");
    await go("replay");
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator("#toast").evaluate((el) => el.classList.remove("show"));
    await page.waitForTimeout(300);
    await page.screenshot({ path: "demo/shots/workspace.png" });
    await page.evaluate(() => marketReplay.seek(marketReplay.engine.end));
    await go("review");
    await page.locator("#route-detail").scrollIntoViewIfNeeded();
    await page.screenshot({ path: "demo/shots/trade-review.png" });
    await page.evaluate(() =>
      marketReplay.seek(marketReplay.engine.start + 143000),
    );
    await go("replay");
    await page.locator("#import-open").click();
    await page.screenshot({ path: "demo/shots/import.png" });
    await page.locator("#import-dialog .dialog-close").click();
  }
  const guide = await page.goto(host.base + "guide.html");
  assert.equal(guide.status(), 200);
  assert.ok(await page.locator("h1").count());
  assert.deepEqual(errors, []);
  for (const device of ["iPhone 13", "Pixel 7", "iPad Mini"]) {
    const ctx = await browser.newContext({ ...devices[device] }),
      p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(host.base, { waitUntil: "networkidle" });
    await p.waitForFunction(() => window.marketReplay?.frame.processed > 0);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      device + " portrait overflow",
    );
    await p.locator("#next").tap();
    await p.locator("#train").tap();
    assert.equal(await p.locator("#play").isDisabled(), true);
    await p.locator("#training-action").tap();
    await p
      .locator("#reason")
      .fill("Wait for a narrower spread and more supporting observations.");
    await p.locator("#commit").tap();
    assert.equal(await p.evaluate(() => marketReplay.training.revealed), true);
    if (!process.env.DEMO_URL && device === "iPhone 13") {
      await p.locator("#training-action").tap();
      await p.evaluate(() =>
        scrollTo(
          0,
          document.querySelector(".chart-panel").getBoundingClientRect().top +
            scrollY -
            12,
        ),
      );
      await p.locator("#toast").evaluate((el) => el.classList.remove("show"));
      await p.waitForTimeout(250);
      await p.locator("#chart").dispatchEvent("pointerleave");
      await p.screenshot({ path: "demo/shots/mobile.png" });
    }
    await p.setViewportSize({
      width: devices[device].viewport.height,
      height: devices[device].viewport.width,
    });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      device + " landscape overflow",
    );
    assert.deepEqual(errs, []);
    await ctx.close();
    console.log(device + ": replay, training, portrait and landscape passed.");
  }
  console.log(
    "Browser checks passed: replay clock, studies, no-hindsight lock/reveal, trade exits, feed gaps, imports, escaping, cited AI contract, exports and responsive layouts.",
  );
} finally {
  await browser.close();
  await host.close();
}
