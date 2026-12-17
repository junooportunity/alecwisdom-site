import { chromium, webkit, firefox } from "playwright";
import { local, admin } from "../scripts/local.mjs";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const { origin, url, mf, db } = await local(8794, { seed: true });
try {
  for (const [driver, channel, phone] of [
    [chromium, "chromium", false],
    [webkit, null, true],
    [firefox, null, false],
  ].filter(([d]) => !process.env.ENGINE || d.name() === process.env.ENGINE)) {
    await db.prepare("DELETE FROM codes").run();
    await db
      .prepare(
        "DELETE FROM plays WHERE viewer IN (SELECT id FROM viewers WHERE invite=?)",
      )
      .bind("sample")
      .run();
    await db.prepare("UPDATE viewers SET position=0").run();
    const browser = await driver.launch(channel ? { channel } : {});
    const name = channel || driver.name();
    try {
      const p = await browser.newPage({
        viewport: phone
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
        ...(phone ? { isMobile: true, hasTouch: true } : {}),
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400)
          console.log(name, r.status(), new URL(r.url()).pathname.slice(0, 45));
      });
      p.setDefaultTimeout(10000);
      const snap = async (id) => {
        await p.evaluate(() => document.fonts.ready);
        if (id === "entry")
          await p.locator(".lockup img").evaluate((img) => img.decode());
        await p.waitForTimeout(300);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          name + id + " overflow",
        );
        await p.screenshot({
          path: ".local/" + name + "-" + id + ".jpg",
          fullPage: true,
        });
      };
      const login = async () => {
        await p.click("#submit");
        await p.waitForFunction(() =>
          /\d{6}/.test(document.querySelector("#sample").textContent),
        );
        await p.fill("#code", (await p.textContent("#sample")).slice(-6));
      };
      console.log(name, "start");
      await p.goto(url);
      await p.waitForFunction(
        () => document.querySelector("[name=first]").value === "Sam",
      );
      await snap("entry");
      await login();
      await p.waitForSelector("#watch");
      assert.ok(await p.evaluate(() => document.querySelector("video").paused));
      await p.reload();
      await p.waitForSelector("#watch");
      await snap("player");
      const codecs = await p.evaluate(() =>
        document
          .querySelector("video")
          .canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'),
      );
      if (codecs) {
        await p.evaluate(() => (document.querySelector("video").muted = true));
        await p.click("#watch");
        await p.waitForFunction(
          () => document.querySelector("video").currentTime > 0.5,
        );
        await p.evaluate(() => {
          document.querySelector("video").currentTime = 112;
        });
        await p.waitForFunction(
          () => document.querySelector("video").currentTime > 113,
        );
        await p.evaluate(() => document.querySelector("video").pause());
        await p.waitForTimeout(450);
        await p.reload();
        await p.waitForFunction(() =>
          document.querySelector("#action").textContent.includes("Resume"),
        );
        console.log(name, "playback and resume OK");
      } else console.log(name, "no H264 decoder, skipped playback");
      await p.goto(origin + "/admin");
      await login();
      await p.waitForSelector("#activityTable tbody tr");
      await snap("activity");
      await p.click('#activityTable tbody tr');
      await p.waitForSelector(".timeline-list");
      await snap("visit-detail");
      await p.click("#dismiss");
      await p.click("#navScripts");
      await p.waitForSelector("#scriptTable tbody tr");
      await snap("scripts");
      await p.click("#navRequests");
      await p.waitForSelector("#requestsTable tbody tr");
      await snap("requests");
      await p.click("#navScreeners");
      await p.waitForSelector("#records tbody tr");
      await snap("admin");
      await p.fill("#search", "Rivera");
      await p.click("#records tbody tr");
      await p.waitForSelector("#block");
      await snap("viewer");
      await p.click("#dismiss");
      await p.click("#new");
      await p.fill("#create [name=first]", "Jo");
      await p.fill("#create [name=last]", "North");
      await p.fill("#create [name=email]", name + "@example.test");
      await p.click("#create .primary");
      await p.waitForSelector("#share");
      const created = await p.inputValue("#share");
      assert.ok(created.includes("#invite="));
      await p.click("#dismiss");
      await p.click("#invites");
      await p.waitForSelector("#records tbody tr");
      await p.click("#config");
      await p.selectOption("[name=mode]", "link");
      await p.click("dialog .primary");
      await p.waitForSelector("dialog", { state: "hidden" });
      await p.click("#new");
      await p.selectOption("[name=type]", "group");
      await p.fill("[name=label]", "Festival");
      await p.click("#create .primary");
      await p.waitForSelector("#share");
      await p.click("#dismiss");
      await p.click("#viewers");
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        p.click("#export"),
      ]);
      assert.match(file.suggestedFilename(), /csv$/);
      assert.deepEqual(errors, []);
      console.log(name, "admin OK");
    } finally {
      await browser.close();
    }
  }
} finally {
  await mf.dispose();
}
