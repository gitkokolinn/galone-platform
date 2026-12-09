import { ownerCampaignOutcomes } from "../../../services/ownerCampaignOutcomes.js";
import {
  freshReport,
  cachedReport,
} from "../../../services/ownerReportCache.js";
import {
  savedViews,
  saveView,
  deleteView,
} from "../../../services/ownerSavedViews.js";
import {
  scheduledReports,
  saveReportSchedule,
  scheduledReport,
  markReportSeen,
} from "../../../services/ownerReportSchedule.js";
import {
  financialExceptions,
  acknowledgeFinancialException,
  saveReportSettings,
} from "../../../services/ownerFinancialExceptions.js";
import { ownerAgentContribution } from "../../../services/ownerAgentContribution.js";
import { ownerCohorts } from "../../../services/ownerCohorts.js";
import {
  closeOwnerDay,
  listOwnerCloses,
  ownerClose,
} from "../../../services/ownerReportCloses.js";
import {
  financialReport,
  financialEntries,
  financialCsv,
} from "../../../services/ownerFinancialReport.js";
import {
  cashAccounts,
  saveCashAccount,
  saveCashCheck,
  saveCashAdjustment,
  cashReconciliation,
} from "../../../services/ownerCash.js";
import {
  expenseHistory,
  listExpenses,
  saveExpense,
  listExpenseTemplates,
  saveExpenseTemplate,
  generateRecurringExpenses,
} from "../../../services/ownerExpenses.js";
import { ownerOperationReceipt } from "../../../services/ownerFinanceCommon.js";
import {
  receiveChatFile,
  discardUnreferencedFile,
  sendChatFile,
} from "../../../services/supportFiles.js";
export default async function ownerFinanceRoutes(app) {
  const guards = [app.authenticateAdmin, app.requireSuperAdmin];
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
  });
  app.get(
    "/admin/finance-report/campaign-outcomes/:id",
    { preHandler: guards },
    (req) => ownerCampaignOutcomes(app, req.params.id),
  );
  app.get("/admin/finance-report/closes", { preHandler: guards }, (req) =>
    listOwnerCloses(app, req.query),
  );
  app.post("/admin/finance-report/closes", { preHandler: guards }, (req) =>
    closeOwnerDay(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.get("/admin/finance-report/closes/:id", { preHandler: guards }, (req) =>
    ownerClose(app, req.params.id),
  );
  app.get(
    "/admin/finance-report/closes/:id/export",
    { preHandler: guards },
    async (req, reply) =>
      reply
        .type("text/csv; charset=utf-8")
        .header("Content-Disposition", "attachment; filename=day-close.csv")
        .send(financialCsv(await ownerClose(app, req.params.id))),
  );
  app.get("/admin/finance-report/cohorts", { preHandler: guards }, (req) =>
    ownerCohorts(app, req.query),
  );
  app.get(
    "/admin/finance-report/agent-contribution",
    { preHandler: guards },
    (req) => ownerAgentContribution(app, req.query),
  );
  app.get("/admin/finance-report/exceptions", { preHandler: guards }, (req) =>
    financialExceptions(app, req.currentAdmin.admin_id, {
      includeAcknowledged: req.query.include_acknowledged === "true",
    }),
  );
  app.post(
    "/admin/finance-report/exceptions/acknowledge",
    { preHandler: guards },
    (req) =>
      acknowledgeFinancialException(
        app,
        req.currentAdmin.admin_id,
        req.body || {},
      ),
  );
  app.post("/admin/finance-report/settings", { preHandler: guards }, (req) =>
    saveReportSettings(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.get("/admin/finance-report/saved-views", { preHandler: guards }, (req) =>
    savedViews(app, req.currentAdmin.admin_id),
  );
  app.post("/admin/finance-report/saved-views", { preHandler: guards }, (req) =>
    saveView(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.post(
    "/admin/finance-report/saved-views/delete",
    { preHandler: guards },
    (req) => deleteView(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.get("/admin/finance-report/scheduled", { preHandler: guards }, (req) =>
    scheduledReports(app, req.currentAdmin.admin_id),
  );
  app.post("/admin/finance-report/scheduled", { preHandler: guards }, (req) =>
    saveReportSchedule(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.get(
    "/admin/finance-report/scheduled/:id",
    { preHandler: guards },
    (req) => scheduledReport(app, req.currentAdmin.admin_id, req.params.id),
  );
  app.post(
    "/admin/finance-report/scheduled/:id/seen",
    { preHandler: guards },
    (req) => markReportSeen(app, req.currentAdmin.admin_id, req.params.id),
  );
  app.get(
    "/admin/finance-report/scheduled/:id/export",
    { preHandler: guards },
    async (req, reply) =>
      reply
        .type("text/csv; charset=utf-8")
        .send(
          financialCsv(
            await scheduledReport(
              app,
              req.currentAdmin.admin_id,
              req.params.id,
            ),
          ),
        ),
  );
  app.get("/admin/finance-report/summary", { preHandler: guards }, (req) =>
    freshReport(app, req.currentAdmin.admin_id, req.query),
  );
  app.get("/admin/finance-report/entries", { preHandler: guards }, (req) =>
    financialEntries(app, req.query),
  );
  app.get(
    "/admin/finance-report/export",
    { preHandler: guards },
    async (req, reply) =>
      reply
        .type("text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          "attachment; filename=financial-report.csv",
        )
        .send(
          financialCsv(
            req.query.report_key
              ? await cachedReport(
                  app,
                  req.currentAdmin.admin_id,
                  req.query.report_key,
                )
              : await financialReport(app, req.query),
          ),
        ),
  );
  app.get("/admin/finance-report/cash/accounts", { preHandler: guards }, () =>
    cashAccounts(app),
  );
  app.get("/admin/finance-report/cash", { preHandler: guards }, () =>
    cashReconciliation(app),
  );
  app.post(
    "/admin/finance-report/cash/accounts",
    { preHandler: guards },
    (req) =>
      saveCashAccount(app, req.currentAdmin.admin_id, null, req.body || {}),
  );
  app.post(
    "/admin/finance-report/cash/accounts/:id",
    { preHandler: guards },
    (req) =>
      saveCashAccount(
        app,
        req.currentAdmin.admin_id,
        req.params.id,
        req.body || {},
      ),
  );
  app.post("/admin/finance-report/cash/checks", { preHandler: guards }, (req) =>
    saveCashCheck(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.post(
    "/admin/finance-report/cash/adjustments",
    { preHandler: guards },
    (req) => saveCashAdjustment(app, req.currentAdmin.admin_id, req.body || {}),
  );
  app.get(
    "/admin/finance-report/operations/:key",
    { preHandler: guards },
    (req) =>
      ownerOperationReceipt(app, req.currentAdmin.admin_id, req.params.key),
  );
  app.get(
    "/admin/finance-report/expenses/:id/history",
    { preHandler: guards },
    (req) => expenseHistory(app, req.params.id, req.query),
  );
  app.get("/admin/finance-report/expenses", { preHandler: guards }, (req) =>
    listExpenses(app, req.query),
  );
  app.post("/admin/finance-report/expenses", { preHandler: guards }, (req) =>
    saveExpense(app, req.currentAdmin.admin_id, null, req.body || {}),
  );
  app.post(
    "/admin/finance-report/expenses/:id",
    { preHandler: guards },
    (req) =>
      saveExpense(
        app,
        req.currentAdmin.admin_id,
        req.params.id,
        req.body || {},
      ),
  );
  app.post(
    "/admin/finance-report/expenses-with-receipt",
    { preHandler: guards },
    async (req) => {
      let attachment;
      try {
        const upload = await receiveChatFile(req, null, { fieldSize: 12000 });
        attachment = upload.attachment;
        if (
          ![
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf",
          ].includes(attachment.mime_type)
        )
          throw Object.assign(
            Error("ပြေစာကို JPG၊ PNG၊ WebP သို့မဟုတ် PDF ဖြင့်တင်ပေးပါ။"),
            { statusCode: 415 },
          );
        let body;
        try {
          body = JSON.parse(upload.body.text);
        } catch {
          throw Object.assign(Error("စရိတ်အချက်အလက်ကို ပြန်စစ်ပေးပါ။"), {
            statusCode: 400,
          });
        }
        return await saveExpense(
          app,
          req.currentAdmin.admin_id,
          null,
          { ...body, receipt_hash: attachment.sha256 },
          attachment,
        );
      } finally {
        if (attachment) await discardUnreferencedFile(app.mysql, attachment);
      }
    },
  );
  app.get(
    "/admin/finance-report/expenses/:id/receipt",
    { preHandler: guards },
    async (req, reply) => {
      const [[file]] = await app.mysql.query(
        "SELECT * FROM owner_finance_documents WHERE expense_id=?",
        [req.params.id],
      );
      return sendChatFile(file, reply);
    },
  );
  app.get(
    "/admin/finance-report/expense-templates",
    { preHandler: guards },
    () => listExpenseTemplates(app),
  );
  app.post(
    "/admin/finance-report/expense-templates",
    { preHandler: guards },
    (req) =>
      saveExpenseTemplate(app, req.currentAdmin.admin_id, null, req.body || {}),
  );
  app.post(
    "/admin/finance-report/expense-templates/:id",
    { preHandler: guards },
    (req) =>
      saveExpenseTemplate(
        app,
        req.currentAdmin.admin_id,
        req.params.id,
        req.body || {},
      ),
  );
  app.post(
    "/admin/finance-report/generate-expenses",
    { preHandler: guards },
    (req) =>
      generateRecurringExpenses(app, req.currentAdmin.admin_id, req.body || {}),
  );
}
