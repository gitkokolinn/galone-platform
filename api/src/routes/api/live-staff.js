import {staffHistory,ensureStaffHistoryIndexes} from '../../services/staffHistory.js';
import {runtimeInfo,assertSupportedRuntime} from '../../services/runtime.js';
// Isolated, dummy-money Live Staff portal. Never accepts owner or bot credentials.
import crypto from "node:crypto";
import {hashAdminPassword,verifyAdminPassword,validAdminLoginPassword,invalidAdminCredentials} from '../../services/adminCredentials.js';
import jwt from "jsonwebtoken";
import {SESSION_MAX_AGE,SESSION_SIGN_OPTIONS,upgradeLegacySession} from '../../services/sessionPolicy.js';
import { fetchDrawing, fetchDrawingHistory } from "../../plugins/helpers.js";
import {
  createRound,
  closeRound,
  startDraw,
  settleRound,
  requestDayClose,
  broadcastRound,
} from "../../services/roundLifecycle.js";
import { setTestingStream } from "../../services/streamControl.js";
import {reportLiveRecoveryPlayback} from '../../services/liveRecovery.js';
import {wakeLiveRecoveryPush} from '../../services/pushDelivery.js';
import {
  publishTiltedVideo,
  MAX_REPLAY_BYTES,
} from "../../services/tiltedVideo.js";
import { normalizeCameraRecording } from "../../services/cameraRecording.js";
import {
  liveGuardView,
  reportLiveAutoPause,
} from "../../services/liveAutoPause.js";
const cookieName = "galone_live_staff";
const fail = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};
const equal = (a, b) => {
  const x = Buffer.from(String(a || "")),
    y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export default async function liveStaffRoutes(app) {
  assertSupportedRuntime();
  const secret = crypto
    .createHmac(
      "sha256",
      process.env.ADMIN_JWT_SECRET ||
        process.env.ADMIN_SECRET_KEY ||
        process.env.ADMIN_TOKEN,
    )
    .update("live-staff-testing-v1")
    .digest("hex");
  const cookieOptions = {
    path: "/api/live-staff",
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.LIVE_STAFF_SECURE_COOKIE === "true",
    maxAge: SESSION_MAX_AGE,
  };
  await app.mysql.query(
    `CREATE TABLE IF NOT EXISTS staff_accounts(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100) NOT NULL,username VARCHAR(80) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,role VARCHAR(30) NOT NULL DEFAULT 'live_staff',is_active TINYINT NOT NULL DEFAULT 1,session_version INT NOT NULL DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  );
  await app.mysql.query(
    `CREATE TABLE IF NOT EXISTS staff_action_audit(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,action VARCHAR(60) NOT NULL,drawing_id INT NULL,outcome VARCHAR(20) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  );
  await ensureStaffHistoryIndexes(app.mysql);
  const username = process.env.TEST_LIVE_STAFF_USERNAME,
    password = process.env.TEST_LIVE_STAFF_PASSWORD;
  if (username && password) {
    if (!/^[a-zA-Z0-9_.-]{3,80}$/.test(username) || password.length < 16)
      throw new Error("Invalid testing Live Staff credentials.");
    const [[account]] = await app.mysql.query(
      "SELECT * FROM staff_accounts WHERE username=?",
      [username],
    );
    if (!account)
      await app.mysql.query(
        "INSERT INTO staff_accounts(name,username,password_hash) VALUES(?,?,?)",
        ["Live Staff", username, await hashAdminPassword(password)],
      );
    else if (account.role !== "live_staff")
      app.log.warn("Live bootstrap account is managed under another role.");

  }
  const attempts = new Map();
  const cleanup = setInterval(() => {
    for (const [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k);
  }, 60000);
  cleanup.unref();
  app.addHook("onClose", async () => clearInterval(cleanup));
  app.addContentTypeParser(
    "video/mp4",
    { parseAs: "buffer", bodyLimit: MAX_REPLAY_BYTES },
    (req, body, done) => done(null, body),
  );
  app.addContentTypeParser(
    "video/webm",
    { parseAs: "buffer", bodyLimit: MAX_REPLAY_BYTES },
    (req, body, done) => done(null, body),
  );
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const path = req.url.split("?")[0];
    const origin = req.headers.origin;
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost):517[345]$/.test(origin))
      return reply.code(403).send({ detail: "Origin not allowed." });
    if (path === "/api/live-staff/login") return;
    let token;
    try {
      token = jwt.verify(req.cookies[cookieName] || "", secret, {
        algorithms: ["HS256"],
        issuer: "galone-testing",
        audience: "live-staff",
      });
    } catch {
      return reply.code(401).send({ detail: "အကောင့်ပြန်ဝင်ပေးပါ။" });
    }
    const [[account]] = await app.mysql.query(
      "SELECT id,name,username,role,session_version FROM staff_accounts WHERE id=? AND is_active=1 AND role='live_staff'",
      [token.sub],
    );
    if (!account || account.session_version !== token.version)
      return reply.code(401).send({ detail: "အကောင့်ပြန်ဝင်ပေးပါ။" });
    req.liveStaff = { ...account, csrf: token.csrf };
    if (
      req.method !== "GET" &&
      req.method !== "HEAD" &&
      !equal(req.headers["x-live-staff-csrf"], token.csrf)
    )
      return reply
        .code(403)
        .send({ detail: "စာမျက်နှာကို ပြန်ဖွင့်ပြီး ထပ်လုပ်ပေးပါ။" });
    const upgraded=path==='/api/live-staff/logout'?null:upgradeLegacySession(token,secret);
    if(path!=='/api/live-staff/logout')reply.setCookie(cookieName,upgraded?.token||req.cookies[cookieName],cookieOptions);
  });
  app.post("/login", async (req, reply) => {
    const key = req.ip,
      now = Date.now();
    let limit = attempts.get(key);
    if (!limit || limit.until < now) {
      limit = { count: 0, until: now + 600000 };
      attempts.set(key, limit);
    }
    if (++limit.count > 12)
      return reply.code(429).send({ detail: "ခဏနားပြီး ထပ်ဝင်ပေးပါ။" });
    const body = req.body || {};
    if (
      typeof body.username !== "string" ||
      !validAdminLoginPassword(body.password)
    )
      return reply
        .code(401)
        .send(invalidAdminCredentials(body.password));
    const [[account]] = await app.mysql.query(
      "SELECT * FROM staff_accounts WHERE username=? AND role='live_staff' AND is_active=1",
      [body.username.trim()],
    );
    // The shared verifier also spends bcrypt work on unknown accounts.
    const valid = await verifyAdminPassword(body.password, account?.password_hash);
    if (!account || !valid)
      return reply
        .code(401)
        .send(invalidAdminCredentials(body.password));
    attempts.delete(key);
    const csrf = crypto.randomBytes(24).toString("hex");
    const token = jwt.sign({ version: account.session_version, csrf }, secret, {
      algorithm: "HS256",
      subject: String(account.id),
      issuer: "galone-testing",
      audience: "live-staff",
      ...SESSION_SIGN_OPTIONS,
    });
    reply.setCookie(cookieName, token, cookieOptions);
    return {
      staff: {
        name: account.name,
        username: account.username,
        role: account.role,
      },
      csrf,
      ...runtimeInfo(),
    };
  });
  app.get("/session", async (req) => ({
    staff: {
      name: req.liveStaff.name,
      username: req.liveStaff.username,
      role: req.liveStaff.role,
    },
    csrf: req.liveStaff.csrf,
    ...runtimeInfo(),
  }));
  app.post("/logout", async (req, reply) => {
    await app.mysql.query("UPDATE staff_accounts SET session_version=session_version+1 WHERE id=?",[req.liveStaff.id]);
    reply.clearCookie(cookieName, cookieOptions);
    return { ok: true };
  });
  app.get("/state", async (req) => {
    const after = Number(req.query.after);
    const incremental = Number.isSafeInteger(after) && after >= 0;
    const [events] = await app.mysql.query(
      incremental
        ? "SELECT id,kind,drawing_id,message,created_at FROM staff_round_events WHERE id>? ORDER BY id LIMIT 100"
        : "SELECT id,kind,drawing_id,message,created_at FROM staff_round_events ORDER BY id DESC LIMIT 15",
      incremental ? [after] : [],
    );
    // Never advance past an event that was not returned in this snapshot.
    const ordered=incremental?events:events.reverse();
    const [[live]] = await app.mysql.query(
      "SELECT video,video_status,betting_paused FROM settings WHERE id=1",
    );
    const drawing = await fetchDrawing(app.mysql,{staff:true});
    if(drawing){
      const [[total]]=await app.mysql.query("SELECT COALESCE(SUM(amount),0) total FROM (SELECT amount FROM requestone WHERE play_id=? AND status='pending' UNION ALL SELECT amount FROM requesttwo WHERE play_id=? AND status='pending') bets",[drawing.id,drawing.id]);
      drawing.total_bet=Number(total?.total||0);
    }
    const [previousDrawing] = await fetchDrawingHistory(app.mysql, 1);
    const previous_results = previousDrawing
      ? [previousDrawing.resultOne, previousDrawing.resultTwo, previousDrawing.resultThree]
      : [];
    return {
      drawing,
      previous_results,
      betting_paused: Boolean(live?.betting_paused),
      live: { ...live, ...(await liveGuardView(app.mysql, live?.video || "")) },
      events: ordered,
      cursor: ordered.at(-1)?.id ?? (incremental?after:0),
      server_time: new Date().toISOString(),
      ...runtimeInfo(),
    };
  });
  app.get("/history",async req=>staffHistory(app.mysql,req.query));
  app.post("/betting-pause", async (req) =>
    audited(req, "betting-pause", async () => {
      const paused = req.body?.paused;
      if (typeof paused !== "boolean") fail("လောင်းကြေး ရပ်နား/ပြန်ဖွင့် အခြေအနေကို မှန်ကန်စွာ ပေးပို့ပါ။");
      await app.mysql.query("UPDATE settings SET betting_paused=? WHERE id=1", [paused ? 1 : 0]);
      app.broadcastToAll({ type: "betting_pause_changed", betting_paused: paused });
      return { ok: true, betting_paused: paused };
    }),
  );
  async function audited(req, action, fn) {
    try {
      const result = await fn();
      await app.mysql.query(
        "INSERT INTO staff_action_audit(staff_id,action,drawing_id,outcome) VALUES(?,?,?,?)",
        [
          req.liveStaff.id,
          action,
          Number(req.body?.drawing_id || req.params.id) || null,
          "success",
        ],
      );
      return result;
    } catch (error) {
      await app.mysql.query(
        "INSERT INTO staff_action_audit(staff_id,action,drawing_id,outcome) VALUES(?,?,?,?)",
        [
          req.liveStaff.id,
          action,
          Number(req.body?.drawing_id || req.params.id) || null,
          "failed",
        ],
      );
      throw error;
    }
  }
  app.post("/round/:action", async (req) =>
    audited(req, `round:${req.params.action}`, async () => {
      const { action } = req.params,
        body = req.body || {},
        drawing = await fetchDrawing(app.mysql),
        actor = `live-staff:${req.liveStaff.id}`;
      const firstRound=!drawing&&(action==='start'||action==='restart')&&body.drawing_id===0;
      if (!firstRound && (
        !Number.isSafeInteger(body.drawing_id) ||
        body.drawing_id !== drawing?.id
      ))
        fail("ပွဲပြောင်းသွားပါပြီ။ လက်ရှိပွဲကို ပြန်စစ်ပေးပါ။", 409);
      const id = drawing?.id??0;
      if (action === "start" || action === "restart") {
        const hasLive = body.expected_live_video !== undefined || body.expected_live_revision !== undefined;
        if (hasLive && (typeof body.expected_live_video !== "string" || body.expected_live_video.length > 512 || !Number.isSafeInteger(body.expected_live_revision) || body.expected_live_revision < 1))
          fail("Live အတည်ပြုချက် မပြည့်စုံပါ။ လက်ရှိ Live ကို ပြန်စစ်ပေးပါ။");
        await createRound(app, {
          restart: action === "restart" || firstRound,
          actor,
          expectedDrawingId: id,
          ...(hasLive ? {expectedLive: {video: body.expected_live_video, revision: body.expected_live_revision}} : {}),
        });
      } else if (action === "close") await closeRound(app, id);
      else if (action === "draw") await startDraw(app, id);
      else if (action === "finish")
        await requestDayClose(app, { expectedDrawingId: id });
      else if (action === "result")
        return {ok:true,...await settleRound(app, id, { results: body.results, actor })};
      else if (action === "cancel") {
        if (body.reason !== "manual")
          fail("ပယ်ဖျက်ရသည့်အကြောင်းကို ရွေးပေးပါ။");
        return {ok:true,...await settleRound(app, id, { reason: body.reason, actor })};
      } else fail("Unknown action.");
      return { ok: true };
    }),
  );
  app.post('/live-health',async req=>{
    const result=await reportLiveRecoveryPlayback(app,{...req.body,actor:`live-staff:${req.liveStaff.id}`,now:new Date()});
    if(result.queued)wakeLiveRecoveryPush(app);
    return result;
  });
  app.post("/live-auto-pause", async (req) =>
    reportLiveAutoPause(app, {
      video: req.body?.video,
      revision: req.body?.revision,
      reason: req.body?.reason,
      observation: req.body?.observation,
      actor: `live-staff:${req.liveStaff.id}`,
    }),
  );
  app.post("/live", async (req) =>
    audited(req, "live", () =>
      setTestingStream(app, {
        url: req.body?.url,
        status: req.body?.status,
        skipUnchanged: true,
        actor: `live-staff:${req.liveStaff.id}`,
      }),
    ),
  );
  app.post(
    "/replay-recording/:id",
    { bodyLimit: MAX_REPLAY_BYTES },
    async (req) =>
      audited(req, "camera-video", async () => {
        const drawing = await fetchDrawing(app.mysql,{staff:true});
        if (
          drawing?.id !== Number(req.params.id) ||
          drawing?.tilted_video?.status !== "waiting"
        )
          fail(
            "ဒီပွဲအတွက် ဗီဒီယိုတင်ပြီးသား ဖြစ်နေပါပြီ သို့မဟုတ် ပွဲပြောင်းသွားပါပြီ။ လက်ရှိပွဲကို ပြန်စစ်ပေးပါ။",
            409,
          );
        const buffer = await normalizeCameraRecording(
          req.body,
          req.headers["content-type"]?.split(";")[0],
        );
        const result = await publishTiltedVideo(app, {
          drawingId: req.params.id,
          buffer,
          actor: `live-staff:${req.liveStaff.id}`,
        });
        if (!result.duplicate) await broadcastRound(app, result.evidence.status==="queued"?null:"tilted_video_ready");
        return result;
      }),
  );
  app.post("/replay/:id", { bodyLimit: MAX_REPLAY_BYTES }, async (req) =>
    audited(req, "tilted-video", async () => {
      const result = await publishTiltedVideo(app, {
        drawingId: req.params.id,
        buffer: req.body,
        actor: `live-staff:${req.liveStaff.id}`,
      });
      if (!result.duplicate) await broadcastRound(app, result.evidence.status==="queued"?null:"tilted_video_ready");
      return result;
    }),
  );
}
