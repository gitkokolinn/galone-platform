import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { resolve } from "node:path";
import Fastify from "fastify";
import multipart from "@fastify/multipart";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import routes from "../src/routes/api/admin/financeReport.js";
import { supportFileRoot } from "../src/services/supportFiles.js";
const db = getPool(),
  app = Fastify();
let actor;
const files = [];
test.before(async () => {
  await ensureOwnerFinance(db);
  const [r] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Finance route fixture',?,'not-a-login-hash','super_admin')",
    [randomUUID() + "@example.test"],
  );
  actor = r.insertId;
  app.decorate("mysql", db);
  app.decorate("authenticateAdmin", async (req, reply) => {
    if (!req.headers.authorization) return reply.code(401).send({});
    req.currentAdmin = {
      admin_id: actor,
      role:
        req.headers.authorization === "Bearer fixture-owner"
          ? "super_admin"
          : "finance_staff",
    };
  });
  app.decorate("requireSuperAdmin", async (req, reply) => {
    if (req.currentAdmin.role !== "super_admin")
      return reply.code(403).send({});
  });
  await app.register(multipart);
  await app.register(routes, { prefix: "/api" });
  await app.ready();
});
test.after(async () => {
  try {
    const [rows] = await db.query(
      "SELECT d.storage_key FROM owner_finance_documents d JOIN owner_expenses e ON e.id=d.expense_id WHERE e.created_by=?",
      [actor],
    );
    for (const r of rows)
      await unlink(resolve(supportFileRoot(), r.storage_key)).catch(() => {});
    await db.query(
      "DELETE d FROM owner_finance_documents d JOIN owner_expenses e ON e.id=d.expense_id WHERE e.created_by=?",
      [actor],
    );
    await db.query(
      "DELETE r FROM owner_expense_revisions r JOIN owner_expenses e ON e.id=r.expense_id WHERE e.created_by=?",
      [actor],
    );
    await db.query("DELETE FROM owner_expenses WHERE created_by=?", [actor]);
    for (const t of ["owner_report_operations", "owner_report_cache"])
      await db.query("DELETE FROM " + t + " WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_users WHERE id=?", [actor]);
  } finally {
    await app.close();
    await db.end();
  }
});
test("every owner financial read/write rejects anonymous and staff callers", async () => {
  for (const url of [
    "/summary?from=2018-01-01&to=2018-01-01",
    "/expenses",
    "/cash",
    "/saved-views",
    "/scheduled",
    "/exceptions",
    "/campaign-outcomes/1",
  ])
    for (const [auth, status] of [
      [undefined, 401],
      ["Bearer fixture-finance", 403],
    ]) {
      const r = await app.inject({
        url: "/api/admin/finance-report" + url,
        headers: auth ? { authorization: auth } : {},
      });
      assert.equal(r.statusCode, status, url);
    }
  const r = await app.inject({
    method: "POST",
    url: "/api/admin/finance-report/expenses",
    headers: { authorization: "Bearer fixture-finance" },
    payload: {},
  });
  assert.equal(r.statusCode, 403);
});
test("receipt uploads retry safely, remain owner-private, preserve original bytes and are downloadable", async () => {
  const body = {
      operation_id: randomUUID(),
      category: "hosting",
      title: "Local receipt fixture",
      amount: 1000,
      period_from: "2018-01-01",
      period_to: "2018-01-01",
    },
    bytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=",
      "base64",
    );
  async function upload() {
    const data = new FormData();
    data.set("text", JSON.stringify(body));
    data.set("file", new Blob([bytes], { type: "image/png" }), "receipt.png");
    const request = new Request("http://fixture/upload", {
      method: "POST",
      body: data,
    });
    return app.inject({
      method: "POST",
      url: "/api/admin/finance-report/expenses-with-receipt",
      headers: {
        authorization: "Bearer fixture-owner",
        "content-type": request.headers.get("content-type"),
      },
      payload: Buffer.from(await request.arrayBuffer()),
    });
  }
  const first = await upload();
  assert.equal(first.statusCode, 200, first.body);
  const id = first.json().id,
    second = await upload();
  assert.equal(second.statusCode, 200);
  assert.equal(second.json().id, id);
  const url = "/api/admin/finance-report/expenses/" + id + "/receipt",
    download = await app.inject({
      url,
      headers: { authorization: "Bearer fixture-owner" },
    });
  assert.equal(download.statusCode, 200);
  assert.deepEqual(download.rawPayload, bytes);
  assert.equal(download.headers["cache-control"], "private, no-store");
  assert.match(download.headers["content-disposition"], /attachment/);
  assert.equal(
    (
      await app.inject({
        url,
        headers: { authorization: "Bearer fixture-finance" },
      })
    ).statusCode,
    403,
  );
  const [[count]] = await db.query(
    "SELECT COUNT(*) n FROM owner_finance_documents WHERE expense_id=?",
    [id],
  );
  assert.equal(count.n, 1);
});
