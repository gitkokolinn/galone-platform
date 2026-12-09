import fp from "fastify-plugin";
import { ensureOwnerFinance } from "../services/ownerFinanceSchema.js";
import { processOwnerReports } from "../services/ownerReportSchedule.js";
import { trackOwnerJob } from "../services/ownerOperations.js";
export default fp(async function ownerReporting(app) {
  await ensureOwnerFinance(app.mysql);
  const status = trackOwnerJob(app, "owner_reports");
  if (process.env.USER_AUTOMATION === "off") return;
  let running = false;
  const tick = async () => {
    if (running || app.operationsMaintenance) return;
    running = true;
    status.start();
    try {
      await processOwnerReports(app);
      status.success();
    } catch (error) {
      status.fail();
      app.log.error({ err: error }, "Owner report generation will retry");
    } finally {
      status.finish();
      running = false;
    }
  };
  let timer, first;
  app.addHook("onReady", async () => {
    timer = setInterval(() => void tick(), 60000);
    first = setTimeout(() => void tick(), 5000);
    timer.unref?.();
    first.unref?.();
  });
  app.addHook("onClose", async () => {
    clearInterval(timer);
    clearTimeout(first);
  });
});
