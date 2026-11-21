const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const base = process.env.WALLET_BASE || "http://127.0.0.1:4201",
  origin = new URL(base).origin,
  local = ["localhost", "127.0.0.1"].includes(new URL(base).hostname);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  let user;
  if (process.env.WALLET_SESSION)
    user = JSON.parse(fs.readFileSync(process.env.WALLET_SESSION, "utf8"));
  else {
    assert(local, "Hosted checks need an existing session");
    assert.equal(
      (await (await fetch(base + "/health")).json()).real_money,
      false,
    );
    const suffix = String(Date.now()).slice(-9),
      r = await fetch(base + "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "wallet" + suffix,
          phone: "097" + suffix,
          password: "WalletUI#2026",
          language: "my",
        }),
      });
    assert.equal(r.status, 200);
    user = await r.json();
  }
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
    ...(!local && process.env.HTTPS_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY } }
      : {}),
  });
  try {
    for (const language of ["my", "ch"].filter(
      (lang) =>
        !process.env.WALLET_LANGUAGE || process.env.WALLET_LANGUAGE === lang,
    )) {
      const t = require("../user/src/locales/" + language + ".json"),
        errors = [],
        unexpected = [],
        writes = [];
      let closed = false,
        closedDay = false,
        recipientFailed = false,
        expired = false,
        eligibilityFailed = false,
        blocked = false,
        postFailure = "",
        deposit = [],
        withdraw = [],
        commission = [];
      const endedDrawing = {
        id: 99999901,
        game_paused: false,
        status: "closed",
        operation: "break",
        resultOne: "none",
        resultTwo: "none",
        resultThree: "none",
        betting_state: {
          type: "closed_for_today",
          can_bet: false,
          results: [],
        },
      };
      let balance = 120000,
        commissionBalance = 25000;
      const c = await browser.newContext({
        locale: "my-MM",
        timezoneId: "America/Los_Angeles",
        viewport: { width: 390, height: 844 },
        serviceWorkers: "block",
        ignoreHTTPSErrors: !local,
      });
      await c.addInitScript(
        ({ origin, language, token }) => {
          if (location.origin !== origin) return;
          localStorage.setItem("token", token);
          localStorage.setItem("language", language);
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: async (value) => {
                window.__copied = value;
              },
            },
          });
        },
        { origin, language, token: user.token },
      );
      await c.routeWebSocket("**/ws/**", (ws) => ws.onMessage(() => {}));
      await c.route("**/*", async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          p = u.pathname;
        if (u.origin !== origin) return route.abort();
        if (!p.startsWith("/api/")) return route.continue();
        const json = (data, status = 200) =>
          route.fulfill({ status, json: data });
        if (p === "/api/payment/status")
          return json({
            open: !closed,
            mode: closed ? "MANUAL" : "AUTO",
            reason: closed ? "manual_closed" : null,
            timezone: "Asia/Yangon",
          });
        if (p === "/api/push/prompt")
          return json({ should_ask: false, subscribed: false });
        if (p === "/api/support/chat/unread") return json({ unread_count: 0 });
        if (p === "/api/user/change-language") return json({ success: true });
        if (p === "/api/recharge/recipient")
          return recipientFailed
            ? json({ code: "recipient_unavailable" }, 503)
            : json({
                id: u.searchParams.get("method") === "wave" ? 2 : 1,
                method: u.searchParams.get("method") || "kpay",
                name: "Receiver Full Name",
                phone:
                  u.searchParams.get("method") === "wave"
                    ? "09900000002"
                    : "09900000001",
                token:
                  u.searchParams.get("method") === "wave"
                    ? "fixture-wave"
                    : "fixture-kpay",
                expires_at: new Date(
                  Date.now() + (expired ? 600 : 1800000),
                ).toISOString(),
              });
        if (p.startsWith("/api/withdraw/eligibility/"))
          return eligibilityFailed
            ? json({ detail: "fixture outage" }, 503)
            : json({
                canWithdraw: !blocked && !closed,
                turnover: {
                  required: 10000,
                  done: blocked ? 5000 : 10000,
                  remaining: blocked ? 5000 : 0,
                  met: !blocked,
                },
                hasUnsettledBet: blocked,
                minRechargeHistoryMet: !blocked,
                paymentOpen: !closed,
                withdrawableAmount: balance,
                heldAmount: 5000,
                message: {
                  my: blocked ? "ကစားပမာဏ မပြည့်သေးပါ။" : "ငွေထုတ်နိုင်ပါပြီ။",
                  ch: blocked ? "尚未满足要求。" : "可以申请提现。",
                },
              });
        if (p.startsWith("/api/recharge/pending/"))
          return json({
            pending_recharges: deposit.filter((x) => x.status === "pending"),
          });
        if (p.startsWith("/api/recharge/history/"))
          return json({ history: deposit, count: deposit.length });
        if (p.startsWith("/api/withdraw/commission/pending/"))
          return json({
            pending_commission_withdrawals: commission.filter(
              (x) => x.status === "pending",
            ),
          });
        if (p.startsWith("/api/withdraw/commission/history/"))
          return json({ history: commission, count: commission.length });
        if (p.startsWith("/api/withdraw/pending/"))
          return json({
            pending_withdrawals: withdraw.filter((x) => x.status === "pending"),
          });
        if (p.startsWith("/api/withdraw/history/"))
          return json({ history: withdraw, count: withdraw.length });
        if (
          req.method() === "POST" &&
          [
            "/api/recharge",
            "/api/withdraw",
            "/api/withdraw/commission",
          ].includes(p)
        ) {
          const body = req.postDataJSON();
          if (postFailure) {
            const failure = postFailure;
            postFailure = "";
            if (failure === "offline") return route.abort("failed");
            return json(
              {
                detail:
                  language === "my"
                    ? "ငွေလွှဲအချက်အလက်ကို ပြန်စစ်ပေးပါ။"
                    : "请核对转账信息。",
              },
              409,
            );
          }
          writes.push({ path: p, body });
          const row = {
            id: 700 + writes.length,
            amount: Number(body.amount),
            method: body.method,
            acc_name: body.acc_name,
            acc_number: body.acc_number,
            transaction_number: body.transaction_number,
            status: "pending",
            created_at: "2026-11-20T17:30:00Z",
          };
          if (p === "/api/recharge") deposit = [row];
          else if (p === "/api/withdraw") withdraw = [row];
          else commission = [row];
          await pause(120);
          return json({
            recharge_id: row.id,
            withdraw_id: row.id,
            new_commission_balance:
              p === "/api/withdraw/commission"
                ? Math.max(0, commissionBalance - Number(body.amount))
                : commissionBalance,
            held_amount: p === "/api/withdraw" ? row.amount : undefined,
            success: true,
          });
        }
        if (!["GET", "HEAD", "OPTIONS"].includes(req.method())) {
          unexpected.push(p);
          return route.abort();
        }
        if (p.startsWith("/api/init/")) {
          const response = await route.fetch(),
            data = await response.json();
          return route.fulfill({
            response,
            json: {
              ...data,
              ...(closedDay ? { drawing: endedDrawing } : {}),
              user: {
                ...data.user,
                balance,
                commission_balance: commissionBalance,
                is_frozen: false,
                verified_recharge_amount: 10000,
                language,
              },
              pending_recharges: deposit.filter((x) => x.status === "pending"),
              recharge_history: deposit,
              pending_withdrawals: withdraw.filter(
                (x) => x.status === "pending",
              ),
              withdraw_history: withdraw,
              pending_commission_withdrawals: commission.filter(
                (x) => x.status === "pending",
              ),
              commission_withdraw_history: commission,
            },
          });
        }
        if (p === `/api/user/${user.user_id}`) {
          const response = await route.fetch(),
            data = await response.json();
          return route.fulfill({
            response,
            json: {
              ...data,
              balance,
              commission_balance: commissionBalance,
              verified_recharge_amount: 10000,
            },
          });
        }
        return route.continue();
      });
      const p = await c.newPage();
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => errors.push(e.message));
      const submit = () => p.locator(".wallet-submit button");
      async function reviewFitsWithoutScroll(kind) {
        for (const size of [
          { width: 320, height: 568 },
          { width: 360, height: 640 },
          { width: 390, height: 844 },
          { width: 768, height: 1024 },
        ]) {
          await p.setViewportSize(size);
          await pause(100);
          const dialog = p.locator(".wallet-review-dialog");
          const content = dialog.locator(".payment-dialog-scroll");
          assert(
            await content.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
            kind + " review shows every field without scrolling at " + JSON.stringify(size),
          );
          const footer = await dialog.locator("footer").boundingBox();
          assert(footer.y >= 0 && footer.y + footer.height <= size.height + 1);
        }
        await p.setViewportSize({ width: 390, height: 844 });
      }
      async function geometry(pageName) {
        for (const size of [
          { width: 320, height: 568 },
          { width: 360, height: 640 },
          { width: 375, height: 667 },
          { width: 390, height: 844 },
          { width: 430, height: 932 },
          { width: 768, height: 1024 },
          { width: 1440, height: 900 },
          { width: 390, height: 420 },
        ]) {
          await p.setViewportSize(size);
          await pause(60);
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            pageName + " page overflow",
          );
          assert(
            await p
              .locator("[data-wallet-page]")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            pageName + " wallet overflow",
          );
          assert.equal(
            await p
              .locator("[data-wallet-help][open], [data-wallet-history][open]")
              .count(),
            0,
          );
          for (const img of await p
            .locator("[data-wallet-methods] img")
            .all()) {
            const box = await img.boundingBox();
            assert(box.width <= 28 && box.height <= 28);
          }
          const length = await p
            .locator("[data-wallet-page]")
            .evaluate((el) => ({ h: el.scrollHeight, v: el.clientHeight }));
          assert(
            length.h < 1200,
            pageName + " compact collapsed height: " + length.h,
          );
          if (size.width === 390 && size.height === 844)
            await p.screenshot({
              path: `/tmp/galone-wallet-${pageName}-${language}.png`,
            });
        }
        await p.setViewportSize({ width: 390, height: 844 });
      }
      async function fillDeposit() {
        await p
          .locator("#recharge-accountHolderName")
          .fill(
            language === "my"
              ? "မောင်သက်ပိုင် အကောင့်ပိုင်ရှင်အမည်ရှည် စမ်းသပ်ခြင်း"
              : "用于测试完整显示的收款人姓名",
          );
        await p.locator("#recharge-phoneNumber").fill("၀၉၁၂၃၄၅၆၇၈၉");
        assert.equal(
          await p.locator("#recharge-phoneNumber").inputValue(),
          "09123456789",
        );
        await p.locator("#recharge-transactionId").evaluate((e) => {
          const clipboardData = new DataTransfer();
          clipboardData.setData("text", "1234500001");
          e.dispatchEvent(
            new ClipboardEvent("paste", {
              bubbles: true,
              cancelable: true,
              clipboardData,
            }),
          );
        });
        assert.equal(
          await p.locator("#recharge-transactionId").inputValue(),
          "00001",
        );
        await p.locator("#recharge-amount").fill("၅၀၀၀");
        assert.equal(await p.locator("#recharge-amount").inputValue(), "5000");
      }
      await p.goto(base + "/recharge");
      await p.getByText("09900000001", { exact: true }).waitFor();
      assert.equal(
        await p.locator(".wallet-recipient-name-label").innerText(),
        t.wallet_receiver_name,
      );
      assert(
        await p.getByText("Receiver Full Name", { exact: true }).isVisible(),
      );
      await geometry("deposit");
      await p.getByRole("button", { name: t.copy, exact: true }).click();
      assert.equal(await p.evaluate(() => window.__copied), "09900000001");
      await p.getByRole("button", { name: "WavePay", exact: true }).click();
      await p.getByText("09900000002", { exact: true }).waitFor();
      await submit().click();
      await p.locator("#recharge-accountHolderName-error").waitFor();
      const reminder = await p
        .locator("[data-submission-notice]")
        .boundingBox();
      assert(
        reminder.y >= 0 && reminder.y + reminder.height < 400,
        "validation reminder is visible near the top",
      );
      assert.equal(writes.length, 0);
      await fillDeposit();
      await p.setViewportSize({ width: 390, height: 420 });
      await p.locator("#recharge-amount").focus();
      await p.locator("#recharge-amount").scrollIntoViewIfNeeded();
      await pause(80);
      const amountBox = await p.locator("#recharge-amount").boundingBox(),
        submitBox = await submit().boundingBox();
      assert(
        amountBox.y >= 0 && amountBox.y + amountBox.height <= submitBox.y + 1,
        "amount stays above the sticky action in a short keyboard viewport",
      );
      await p.setViewportSize({ width: 390, height: 844 });
      await p.locator("#recharge-amount").fill("4000");
      await submit().click();
      await p.locator("#recharge-amount-error").waitFor();
      assert.equal(writes.length, 0);
      await p.locator("#recharge-amount").fill("5000");
      await submit().click();
      const review = p.getByRole("dialog", {
        name: t.wallet_review_title,
        exact: true,
      });
      await review.waitFor();
      await reviewFitsWithoutScroll("deposit");
      assert.equal(
        await p.locator("[data-submission-notice]").count(),
        0,
        "old validation or copy feedback is cleared before review",
      );
      for (const size of [
        { width: 320, height: 568 },
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
        { width: 390, height: 320 },
      ]) {
        await p.setViewportSize(size);
        await pause(100);
        const bounds = await review.boundingBox(),
          actions = await review.locator("footer").boundingBox();
        assert(
          bounds.y >= 0 &&
            bounds.y + bounds.height <= size.height + 1 &&
            actions.y + actions.height <= size.height + 1,
          JSON.stringify({
            reason: "review and actions fit the visible viewport",
            size,
            bounds,
            actions,
          }),
        );
        for (const field of await review
          .locator(".payment-details>div")
          .all()) {
          const label = await field.locator("dt").boundingBox(),
            value = await field.locator("dd").boundingBox();
          assert(
            value.y >= label.y + label.height - 1,
            "each value follows its own label",
          );
          assert(
            await field
              .locator("dd")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            "review text is never cut horizontally",
          );
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.screenshot({
        path: `/tmp/galone-payment-review-${language}.png`,
      });
      assert((await review.innerText()).includes("09900000002"));
      assert.equal(writes.length, 0);
      await review
        .getByRole("button", { name: t.wallet_edit_details, exact: true })
        .click();
      assert.equal(
        await p.locator("#recharge-transactionId").inputValue(),
        "00001",
      );
      await p.locator("[data-wallet-help] summary").click();
      assert(
        (await p.locator("[data-wallet-help]").innerText()).includes(
          t.transaction_id_note,
        ),
      );
      await p.locator("[data-wallet-help] summary").click();
      await submit().click();
      await p.setViewportSize({ width: 390, height: 320 });
      const box = await review.boundingBox();
      assert(box.y >= 0 && box.y + box.height <= 321);
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .evaluate((e) => {
          e.click();
          e.click();
        });
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 1);
      assert.equal(writes[0].body.transaction_number, "00001");
      assert.equal(writes[0].body.recipient_token, "fixture-wave");
      assert(await submit().isDisabled());
      const receipt = p.locator("[data-payment-receipt]");
      await receipt.waitFor();
      assert((await receipt.innerText()).includes(t.wallet_received_pending));
      assert((await receipt.innerText()).includes("5,000"));
      const receiptBox = await receipt.boundingBox();
      assert(
        receiptBox.y >= 0 && receiptBox.y + receiptBox.height <= 321,
        "request acknowledgement stays visible even in a short viewport",
      );
      await p.setViewportSize({ width: 390, height: 844 });
      if (language === "my") {
        await pause(5200);
        assert(
          await receipt.isVisible(),
          "important request acknowledgement does not vanish on a timer",
        );
      }
      await p.screenshot({
        path: `/tmp/galone-payment-receipt-${language}.png`,
      });
      await receipt
        .locator("footer")
        .getByRole("button", { name: t.close, exact: true })
        .click();
      await p.reload();
      await p.locator("#wallet-latest-request").waitFor();
      assert(await submit().isDisabled());
      deposit[0].status = "cancelled";
      deposit[0].cancel_reason = {
        my: "အကောင့် ပြန်စစ်ပါ။",
        ch: "请核对账户。",
      };
      await p.reload();
      await p.locator("#wallet-latest-request .text-red-200").first().waitFor();
      await p.locator("[data-wallet-history]>summary").click();
      await p.locator(".wallet-history-list summary").click();
      assert(
        (await p.locator("[data-wallet-history]").innerText()).includes(
          "2026/11/21",
        ) || language === "ch",
      );
      assert(
        !/[၀-၉]/.test(await p.locator("[data-wallet-history]").innerText()),
      );
      deposit = [];
      await p.goto(base + "/withdraw");
      await p.locator("#withdraw-amount").waitFor();
      await geometry("withdraw");
      await p.locator("#withdraw-accountHolderName").fill("Fixture Receiver");
      await p.locator("#withdraw-phoneNumber").fill("09900000003");
      await p.locator("#withdraw-amount").fill("5000");
      await submit().click();
      await review.waitFor();
      assert.equal(writes.length, 1);
      await reviewFitsWithoutScroll("withdraw");
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .click();
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 2);
      assert.equal(writes[1].body.amount, 5000);
      assert(await submit().isDisabled());
      withdraw = [];
      await p.goto(base + "/withdraw");
      await p
        .getByRole("button", { name: t.commission_withdraw, exact: true })
        .click();
      await p
        .locator("#withdraw-accountHolderName")
        .fill("Commission Receiver");
      await p.locator("#withdraw-phoneNumber").fill("09900000004");
      assert.equal(await p.locator("#withdraw-amount").count(), 0);
      await geometry("commission");
      await submit().click();
      await review.waitFor();
      assert((await review.innerText()).includes("25,000"));
      await reviewFitsWithoutScroll("commission");
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .click();
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 3);
      assert.equal(writes[2].body.amount, commissionBalance);
      assert(await submit().isDisabled());
      commission = [];
      commissionBalance = 3000;
      const freshInit = p.waitForResponse((response) =>
        new URL(response.url()).pathname.startsWith("/api/init/"),
      );
      await p.goto(base + "/withdraw");
      await (await freshInit).finished();
      await pause(80);
      await p
        .getByRole("button", { name: t.commission_withdraw, exact: true })
        .click();
      await p
        .locator("[data-wallet-withdraw-state] li")
        .filter({ hasText: t.wallet_block_commission_min })
        .waitFor();
      assert(await submit().isDisabled());
      commissionBalance = 25000;
      balance = 3000;
      await p.goto(base + "/withdraw");
      await p
        .locator("[data-wallet-withdraw-state] li")
        .filter({ hasText: t.wallet_block_balance_min })
        .waitFor();
      assert(await submit().isDisabled());
      balance = 120000;
      blocked = true;
      await p.goto(base + "/withdraw");
      await p.locator("[data-wallet-conditions]").waitFor();
      await p.locator("[data-wallet-withdraw-state=blocked] ul").waitFor();
      const reasons = p.locator("[data-wallet-withdraw-state=blocked] li");
      assert.equal(await reasons.count(), 3);
      for (const reason of await reasons.all())
        assert(await reason.isVisible());
      assert((await reasons.allInnerTexts()).join(" ").includes("5,000"));
      assert((await reasons.allInnerTexts()).join(" ").includes(language === "my" ? "1 ဆ" : "1倍"));
      await p.screenshot({
        path: `/tmp/galone-withdraw-blockers-${language}.png`,
      });
      assert(await submit().isDisabled());
      await p.locator("[data-wallet-conditions] summary").click();
      assert(
        (await p.locator("[data-wallet-conditions]").innerText()).includes(
          "5,000",
        ),
      );
      eligibilityFailed = true;
      await p.reload();
      await p.getByText(t.wallet_eligibility_failed, { exact: true }).waitFor();
      assert(await submit().isDisabled());
      eligibilityFailed = false;
      blocked = false;
      recipientFailed = true;
      await p.evaluate(() => sessionStorage.clear());
      await p.goto(base + "/recharge");
      await p
        .getByText(t.deposit_recipient_unavailable, { exact: true })
        .waitFor();
      assert(await submit().isDisabled());
      recipientFailed = false;
      await p
        .getByRole("button", { name: t.deposit_recipient_retry, exact: true })
        .click();
      await p.getByText("09900000001", { exact: true }).waitFor();
      assert(!(await submit().isDisabled()));
      for (const failure of ["server", "offline"]) {
        await fillDeposit();
        postFailure = failure;
        await submit().click();
        await review.waitFor();
        await review
          .getByRole("button", { name: t.wallet_send_request, exact: true })
          .click();
        const failed = p.locator("[data-payment-receipt]");
        await failed.waitFor();
        assert(
          (await failed.innerText()).includes(
            t[
              failure === "offline"
                ? "wallet_unsure_title"
                : "wallet_submit_error_title"
            ],
          ),
        );
        const box = await failed.boundingBox();
        assert(box.y >= 0 && box.y + box.height <= 845);
        if (failure === "offline")
          assert(
            (await failed.innerText()).includes(t.wallet_uncertain_submit),
          );
        await failed
          .locator("footer")
          .getByRole("button", {
            name:
              failure === "offline"
                ? t.wallet_view_request
                : t.wallet_edit_details,
            exact: true,
          })
          .click();
        await failed.waitFor({ state: "hidden" });
        assert.equal(await p.locator("#recharge-amount").inputValue(), "5000");
      }
      expired = true;
      await p.evaluate(() => sessionStorage.clear());
      await p.reload();
      await fillDeposit();
      await p.getByText(t.deposit_recipient_expired, { exact: true }).waitFor();
      assert(await submit().isDisabled());
      assert(
        await p
          .getByRole("button", { name: t.deposit_recipient_retry, exact: true })
          .isDisabled(),
      );
      expired = false;
      closed = true;
      await p.goto(base + "/recharge");
      await p.locator("[data-payment-closed-notice]").waitFor();
      assert(await submit().isDisabled());
      await p.goto(base + "/withdraw");
      await p.locator("[data-payment-closed-notice]").waitFor();
      assert(await submit().isDisabled());
      closedDay = true;
      await p.route("**/api/drawing/current", (route) =>
        route.fulfill({
          json: endedDrawing,
        }),
      );
      await p.goto(base + "/");
      await p.locator("[data-game-ended]").waitFor();
      assert.equal(
        await p
          .getByRole("heading", { name: t.today_betting_closed, exact: true })
          .count(),
        1,
      );
      assert.equal(
        await p
          .locator("[data-game-ended]")
          .getByText(t.good_luck_tomorrow, { exact: true })
          .count(),
        1,
      );
      assert.equal(
        await p
          .locator("[data-game-ended]")
          .getByText(t.dont_miss_tomorrow, { exact: true })
          .count(),
        0,
      );
      for (const width of [320, 390, 768, 1440]) {
        await p.setViewportSize({ width, height: 844 });
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        assert(
          await p
            .locator(".game-ended-card")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        if (width === 1440) {
          const region = await p.locator("[data-game-ended]").boundingBox();
          assert(
            Math.abs(region.width - width * 0.45) < 2,
            "closed-day Live region retains the desktop column width",
          );
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.screenshot({ path: `/tmp/galone-game-ended-${language}.png` });
      assert.deepEqual(unexpected, []);
      assert.deepEqual(errors, []);
      console.log(
        `PASS ${language}: 24 responsive wallet layouts; English digits in Myanmar browser locale; native/fullwidth input, last-five transaction zeroes, method/recipient switch, copy, validation, review/edit, single confirmation, pending/reload, rejection history, commission full amount, eligibility/error, recipient retry/expiry and closed-service guards, clear blocker list, visible validation, grouped review, persistent central receipt, submission failure/uncertainty, recipient name and concise end-of-day screen. All payment mutations mocked.`,
      );
      await c.unrouteAll({ behavior: "wait" });
      await c.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(String(e.stack).split("\n").slice(0, 8).join("\n"));
  process.exitCode = 1;
});
