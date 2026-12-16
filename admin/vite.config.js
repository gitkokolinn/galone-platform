import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig(({ mode }) => {
  const staff = mode === "live-staff";
  const finance = mode === "finance-staff";
  const support = mode === "support-staff";
  const portal = staff || finance || support;
  const folder = support ? "support-staff" : finance ? "finance-staff" : "live-staff";
  const financeShared = finance || process.env.VITE_FINANCE_SHARED_TEST === 'true';
  return {
    ...(portal
      ? {
          root: fileURLToPath(new URL("./" + folder, import.meta.url)),
          publicDir: fileURLToPath(
            new URL(support?"./public/support-staff":"./public/live-staff", import.meta.url),
          ),
          build: {
            outDir: fileURLToPath(
              new URL("./dist-" + folder, import.meta.url),
            ),
            emptyOutDir: true,
            ...(finance ? {rollupOptions:{output:{inlineDynamicImports:true}}} : {}),
            ...(staff ? {rollupOptions:{input:{main:fileURLToPath(new URL('./live-staff/index.html',import.meta.url)),display:fileURLToPath(new URL('./live-staff/display/index.html',import.meta.url))}}} : {}),
          },
        }
      : {}),
    base: portal
      ? "/" + folder + "/"
      : process.env.VITE_PUBLIC_PREVIEW === "true"
        ? "/owner-testing/"
        : "/",
    // Each portal runs its own dev server; sharing one optimize cache makes
    // their React dependency URLs diverge and causes invalid-hook-call errors.
    cacheDir: fileURLToPath(new URL("./node_modules/.vite-" + mode, import.meta.url)),
    plugins: [react(), ...(financeShared ? [{name:'shared-test-csp',transformIndexHtml(html){return html.replace("connect-src 'none'", "connect-src 'self'").replace("style-src 'self'", "style-src 'self' 'unsafe-inline'").replace("GALONE — Staff Demo", "ဂလုံးဂလုံး — ငွေစာရင်း စီမံခန့်ခွဲရေး")}}] : [])],
    server: {
      host: "127.0.0.1",
      port: support ? 5177 : finance ? 5179 : staff ? 5175 : 5174,
      strictPort: true,
      proxy: {
        "/api": { target: "http://127.0.0.1:4000", ws: support },
        "/animal-dice-stage.html": { target: "http://127.0.0.1:5173" },
        "/fonts": { target: "http://127.0.0.1:5173" },
        "/vendor": { target: "http://127.0.0.1:5173" },
        ...((support || staff || financeShared) ? {} : {
          // The owner portal embeds the finance portal in an iframe. In local
          // development it lives on its own port; proxy it so the embed works.
          "/finance-staff": { target: "http://127.0.0.1:5179", ws: true },
        }),
      },
    },
    preview: { host: "127.0.0.1", port: support ? 5177 : finance ? 5179 : staff ? 5175 : 5174, strictPort: true },
  };
});
