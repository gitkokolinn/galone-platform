const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const ts = require("../user/node_modules/typescript"),
  root = path.resolve(__dirname, "..");
const {createRequire}=require("node:module");
const nativeDigits = "၀၁၂၃၄၅၆၇၈၉";
function load(file, language = "my") {
  const moduleRequire=createRequire(path.join(root,file));
  const exports = {},
    source = fs.readFileSync(path.join(root, file), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(
    code,
    {
      exports,
      require: (name) =>
        name === "react"
          ? {}
          : name.endsWith(".json")
            ? JSON.parse(
                fs.readFileSync(
                  path.join(root, path.dirname(file), name),
                  "utf8",
                ),
              )
            : moduleRequire(name),
      localStorage: { getItem: () => language },
      Intl,
      Date,
    },
    { filename: file },
  );
  return exports;
}
test("Myanmar and Chinese money, dates and Yangon midnight always use 0–9", () => {
  for (const language of ["my", "ch"]) {
    const f = load("user/src/i18n.ts", language);
    assert.equal(f.formatMoney(1234567.5, language), '1,234,567 '+f.translate('currency_short',language));
    assert.equal(f.wholeKyat(10000.75),'10,000');
    assert.equal(f.wholeKyat(9500.75),'9,500');
    assert.equal(f.wholeKyat(NaN),'0');
    assert.equal(f.formatDate("2026-11-20T17:30:00Z", "time"), "00:00");
    assert.equal(f.formatDate("2026-11-20T17:29:00Z", "time"), "23:59");
    assert.equal(
      f.formatDate("2026-11-20T17:30:00Z", "date"),
      language === "ch" ? "2026年11月21日" : "2026/11/21",
    );
    assert(!/[၀-၉]/.test(f.formatDate("2026-11-20T17:30:00Z")));
    assert.equal(
      f.moneyWording(
        "ဆု " +
          String.fromCodePoint(0x1041, 0x1040, 0x1040, 0x1040, 0x1040) +
          " ကျပ်",
      ),
      "ဆု 10000 ကျပ်",
    );
  }
});
test("Myanmar and fullwidth numeric input still normalizes without losing leading zeroes", () => {
  const { normalizePaymentDigits } = load("user/src/utils/paymentInput.ts");
  assert.equal(normalizePaymentDigits("၀၉၁၂၃၄၅၆၇၈၉"), "09123456789");
  assert.equal(normalizePaymentDigits("０９１２３４５６７８９"), "09123456789");
  assert.equal(normalizePaymentDigits("00၁၂３4"), "001234");
});
test("UI, staff bot and server generated copy contain no native digits; formatters specify locale", () => {
  const problems = [];
  function inspect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.name === "node_modules" ||
        entry.name.startsWith("dist") ||
        entry.name === "testing"
      )
        continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        inspect(file);
        continue;
      }
      if (
        !/\.(js|jsx|ts|tsx|mjs|json)$/.test(file) ||
        /\.(test|spec)\.|\.d\.ts$/.test(file)
      )
        continue;
      const source = fs.readFileSync(file, "utf8"),
        relative = path.relative(root, file);
      if (file.endsWith(".json")) {
        if (/[၀-၉]/.test(source)) problems.push(relative + ": native digits");
        continue;
      }
      const tree = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
        /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JS,
      );
      function visit(node) {
        if (
          (ts.isStringLiteral(node) ||
            ts.isNoSubstitutionTemplateLiteral(node) ||
            ts.isTemplateHead(node) ||
            ts.isTemplateMiddle(node) ||
            ts.isTemplateTail(node) ||
            ts.isJsxText(node)) &&
          node.text !== nativeDigits &&
          /[၀-၉]/.test(node.text)
        )
          problems.push(relative + ": native display literal");
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          [
            "toLocaleString",
            "toLocaleDateString",
            "toLocaleTimeString",
          ].includes(node.expression.name.text) &&
          (!node.arguments.length ||
            (ts.isArrayLiteralExpression(node.arguments[0]) &&
              !node.arguments[0].elements.length))
        )
          problems.push(relative + ": implicit numeric locale");
        ts.forEachChild(node, visit);
      }
      visit(tree);
    }
  }
  for (const dir of [
    "user/src",
    "admin/src",
    "admin/live-staff",
    "admin/finance-staff",
    "admin/support-staff",
    "admin/shared",
    "api/src",
    "staff-bot",
  ])
    inspect(path.join(root, dir));
  assert.deepEqual(problems, []);
});

test("admin dates retain Myanmar wording with English numeric amounts and time", () => {
  const f = load("admin/src/lib/format.js");
  assert.equal(f.mmk(1234567.5), "1,234,567.5 ကျပ်");
  for (const key of ["dateShort", "dateTime", "mmtTime"]) {
    const text = f[key]("2026-11-20T17:45:00Z");
    assert(!/[၀-၉]/.test(text), key);
    assert(/[0-9]/.test(text), key);
  }
  assert.match(f.dateTime("2026-11-20T17:45:00Z"), /\b0:15/);
});
