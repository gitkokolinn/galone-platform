const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const root = path.resolve(__dirname, ".."),
  base = "http://127.0.0.1:4293",
  out =
    process.env.OWNER_PROFIT_OUT ||
    "/workspace/audits/owner-upgrade-20261209/ui";
fs.mkdirSync(out, { recursive: true });
(async () => {
  let server, browser;
  const errors = [],
    requests = [];
  try {
    const { profitStatement } = await import("../shared/ownerFinance.js");
    const totals = profitStatement({
      stake: 250000,
      payout: 300000,
      bonus: 2000,
      cashback: 500,
      commission: 7500,
      operating_expenses: 10000,
      deposited: 150000,
      withdrawn: 30000,
      commission_paid: 5000,
    });
    const report = {
      range: {
        start: "2026-12-01",
        end: "2026-12-09",
        as_of: "2026-12-09T00:00:00Z",
      },
      report_at: "2026-12-09T00:00:00Z",
      schema_version: 1,
      totals,
      daily: [{ day: "2026-12-09", ...totals }],
      quality: {
        status: "provisional",
        notes: ["စရိတ်စစ်ဆေးရန်"],
        legacy_commission_bets: 0,
      },
      liabilities: {
        wallet_balance: "10000",
        withdraw_hold: "5000",
        commission_balance: "2000",
        total: "17000",
          pending:{stakes:"1000",earned_commission:"30",bonuses:"2000",legacy_commission_bets:0},
      },
    };
    server = http.createServer((req, res) => {
      const dist = root + "/admin/dist";
      let file = path.resolve(
        dist,
        "." + new URL(req.url, base).pathname.replace(/^\/owner-testing/, ""),
      );
      if (
        !file.startsWith(dist + "/") ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        file = dist + "/index.html";
      res.setHeader(
        "content-type",
        {
          ".html": "text/html",
          ".js": "application/javascript",
          ".css": "text/css",
          ".png": "image/png",
          ".webp": "image/webp",
          ".woff2": "font/woff2",
        }[path.extname(file)] || "application/octet-stream",
      );
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(4293, "127.0.0.1", r));
    browser = await chromium.launch({
      ...(process.env.USE_BUNDLED_CHROMIUM === "1"
        ? {}
        : { executablePath: "/usr/bin/chromium" }),
      args: ["--no-sandbox"],
    });
    for (const width of [1440, 390]) {
      const operations = new Map(),
        expenseWrites = [];
      let lost = true;
      const c = await browser.newContext({
        viewport: { width, height: 1000 },
        serviceWorkers: "block",
        reducedMotion: "reduce",
      });
      await c.addInitScript(() =>
        localStorage.setItem(
          "golone_admin_auth",
          JSON.stringify({
            token: "fixture-only",
            admin: {
              id: 7,
              admin_id: 7,
              name: "Fixture Owner",
              role: "super_admin",
            },
          }),
        ),
      );
      await c.routeWebSocket("**/ws/**", (ws) => ws.onMessage(() => {}));
      await c.route("**/*", async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          p = u.pathname;
        if (u.origin !== base) return route.abort();
        if (!p.startsWith("/api/")) return route.continue();
        requests.push(p + u.search);
        const json = (body, status = 200) =>
          route.fulfill({ json: body, status });
        if (
          req.method() === "POST" &&
          /\/finance-report\/expenses(?:-with-receipt)?$/.test(p)
        ) {
          let b;
          if (p.endsWith("with-receipt")) {
            assert.match(
              req.headers()["content-type"],
              /^multipart\/form-data; boundary=/,
            );
            const match = req
              .postDataBuffer()
              .toString()
              .match(/name="text"\r\n\r\n([\s\S]*?)\r\n--/);
            assert(match, "multipart contains the expense payload");
            b = JSON.parse(match[1]);
          } else b = req.postDataJSON();
          expenseWrites.push(b);
          const result = { ok: true, id: 1, version: 1 };
          if (width === 1440 || !lost) operations.set(b.operation_id, result);
          if (lost) {
            lost = false;
            return route.abort("failed");
          }
          return json(result);
        }
        if (p.includes("/finance-report/operations/")) {
          const result = operations.get(p.split("/").at(-1));
          return json(result ? { found: true, result } : { found: false });
        }
        if (req.method() !== "GET")
          return json({ detail: "Test blocks writes" }, 403);
        if (p.endsWith("/auth/me"))
          return json({
            admin: {
              id: 7,
              admin_id: 7,
              role: "super_admin",
              name: "Fixture Owner",
            },
          });
        if (p.endsWith("/insights/overview"))
          return json({
            summary: {
              new_players: 4,
              played: 3,
              deposited: 150000,
              withdrawn: 30000,
              stake: 250000,
              payout: 300000,
              net: 50000,
              winners: 2,
              losers: 1,
            },
            range: report.range,
            daily: [],
            winners: [],
            losers: [],
            attention: { deposits: 1, withdrawals: 2 },
            online: 1,
          });
        if (p.endsWith("/finance-report/summary")) return json(report);
        if (p.endsWith("/finance-report/scheduled"))
          return json({
            data: [],
            schedule: { enabled: 0, minute_of_day: 30, version: 0 },
          });
        if (p.endsWith("/finance-report/saved-views"))
          return json({ data: [], known_ids: [] });
        if (p.endsWith("/finance-report/exceptions"))
          return json({ data: [], aging: [], settings: {}, version: 0 });
        if (p.endsWith("/finance-report/cash"))
          return json({
            accounts: [],
            checks: [],
            adjustments: [],
            reconciliation: null,
          });
        if (p.endsWith("/finance-report/expenses"))
          return json({ data: [], total_pages: 1 });
        if (p.endsWith("/finance-report/expense-templates"))
          return json({ data: [] });
        if (p.endsWith("/insights/users"))
          return json({
            data: [],
            total: 0,
            total_pages: 1,
            summary: {},
            range: report.range,
          });
        if (p.endsWith("/finance-report/cohorts"))
          return json({ data:[], summary:{registered:4,first_deposit:2,first_settled_play:2}, observed_at:"2026-12-10T01:00:00Z", definition:"Fixture" });
        if (p.endsWith("/finance-report/entries"))
          return json({ data: [], total_pages: 1 });
        return json({ data: [], total: 0, total_pages: 1 });
      });
      const p = await c.newPage();
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(base + "/owner-testing/?from=2026-12-01&to=2026-12-09");
      await p
        .locator("[data-owner-financial-report] .ow-metric")
        .first()
        .waitFor();
      assert.equal(
        await p.locator(".ow-primary-metrics .ow-negative").count(),
        2,
      );
      await p
        .getByRole("button", { name: "စရိတ်နုတ်ပြီးအမြတ်", exact: false })
        .click();
      await p.locator("#owner-finance-detail[open]").waitFor();
      await p
        .getByRole("button", { name: "လုပ်ငန်းစရိတ်", exact: true })
        .click();
      await p
        .getByRole("button", { name: "စရိတ်ထည့်မည်", exact: true })
        .click();
      await p.getByLabel("ပမာဏ (ကျပ်ပြည့်)", { exact: true }).fill("1000");
      assert.equal(
        await p.getByLabel("ပမာဏ (ကျပ်ပြည့်)", { exact: true }).inputValue(),
        "1000",
      );
      if (width === 1440)
        await p
          .locator("input[type=file]")
          .first()
          .setInputFiles({
            name: "receipt.png",
            mimeType: "image/png",
            buffer: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=",
              "base64",
            ),
          });
      await p.getByRole("button", { name: "သိမ်းမည်", exact: true }).click();
      await p
        .getByRole("alert")
        .filter({ hasText: "သိမ်းပြီး/မပြီး" })
        .waitFor();
      const key = expenseWrites[0].operation_id;
      await p.reload();
      await p
        .getByRole("button", { name: "စရိတ်နုတ်ပြီးအမြတ်", exact: false })
        .click();
      await p
        .getByRole("button", { name: "လုပ်ငန်းစရိတ်", exact: true })
        .click();
      await p.getByRole("button", { name: "ပြန်စစ်မည်", exact: true }).click();
      await p.getByText("သိမ်းပြီးပါပြီ။", { exact: true }).waitFor();
      assert.equal(expenseWrites.length, width === 1440 ? 1 : 2);
      assert(
        expenseWrites.every((b) => b.operation_id === key),
        "reload retains one request identity before/after commit",
      );
      await p
        .getByRole("button", { name: "ငွေဝင်/ထွက်နှင့် လက်ကျန်", exact: true })
        .click();
      await p
        .getByText("အစလက်ကျန်နှင့် နောက်စစ်ဆေးချိန်လက်ကျန်ကို", {
          exact: false,
        })
        .waitFor();
      await p.getByText('ရလဒ် / ရယူမှု စောင့်ဆိုင်းစာရင်း',{exact:true}).click();await p.getByText('မပြီးဆုံးပွဲမှ မိတ်ဆက်ခ (လက်ကျန်ထဲ ပါပြီး)',{exact:true}).waitFor();
      await p
        .getByText("အမြတ်နှင့် ငွေစီးဆင်းမှုအလားအလာ", { exact: true })
        .click();
      await p.locator(".ow-profit-chart svg").first().waitFor();
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 2,
        ),
        false,
        "no horizontal page overflow",
      );
      await p.screenshot({
        path: out + "/overview-" + width + ".png",
        fullPage: true,
      });
      if (width === 1440) {
        await p.emulateMedia({ media: "print" });
        assert(await p.locator(".ow-print-summary").isVisible());
        assert(!(await p.locator(".ow-primary-metrics").isVisible()));
        await p.pdf({ path: out + "/profit-summary.pdf", format: "A4" });
        await p.emulateMedia({ media: "screen" });
      }
      await p.getByText("အကောင့်သစ်မှ ပြန်လည်အသုံးပြုမှုအထိ",{exact:true}).click();
      const fundedLink = p.getByRole("link",{name:"ငွေသွင်းထားသူ",exact:true});
      await fundedLink.waitFor();
      const cohortUrl = new URL(await fundedLink.getAttribute("href"),base);
      assert.equal(cohortUrl.searchParams.get("to"),"2026-12-10");
      assert.equal(cohortUrl.searchParams.get("registered_to"),"2026-12-09");
      await fundedLink.click();
      await p.getByRole("button",{name:"ငွေသွင်း/ကစားမှု စစ်ထုတ်မှုဖယ်ရန်",exact:true}).waitFor();
      await p.getByRole("button",{name:"စစ်ထုတ်ရန်",exact:true}).click();
      await p.getByText("အသေးစိတ် စစ်ထုတ်ရန်",{exact:true}).click();
      assert.equal(await p.getByRole("combobox",{name:/^ငွေသွင်း\/ကစားမှု/}).inputValue(),"funded");
      await p.getByRole("combobox",{name:/^ငွေသွင်း\/ကစားမှု/}).selectOption("never_settled");
      await p.getByRole("button",{name:"စစ်ထုတ်မည်",exact:true}).click();
      await p.waitForURL(/funding=never_settled/);
      await p.goto(base + "/owner-testing/users?from=2026-12-01&to=2026-12-09");
      await p.getByRole("button", { name: "စစ်ထုတ်ရန်", exact: true }).click();
      const before = requests.filter((x) =>
        x.startsWith("/api/admin/insights/users"),
      ).length;
      await p.getByLabel("အနိုင်အရှုံး", { exact: true }).selectOption("lost");
      await p.getByLabel("ရှုံးငွေ အနည်းဆုံး", { exact: true }).fill("1000");
      await p.getByLabel("ရှုံးငွေ အများဆုံး", { exact: true }).fill("5000");
      assert.equal(
        requests.filter((x) => x.startsWith("/api/admin/insights/users"))
          .length,
        before,
        "draft changes do not request new list",
      );
      await p.getByRole("button", { name: "စစ်ထုတ်မည်", exact: true }).click();
      await p.waitForURL(/net_min=-5000/);
      assert(p.url().includes("net_max=-1000"));
      assert.equal(await p.locator("#owner-player-filters").count(), 0);
      await c.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      out + "/results.json",
      JSON.stringify({ viewports: [1440, 390], errors, requests }, null, 2),
    );
    console.log(
      "PASS: financial cards, atomic filters, multipart receipt, reload recovery before/after commit, private print summary and responsive chart",
    );
  } finally {
    await browser?.close();
    await new Promise((r) => (server ? server.close(r) : r()));
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
