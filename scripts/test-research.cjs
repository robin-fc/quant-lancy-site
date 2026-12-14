/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS loader for the Node test runner. */
// Compile local TypeScript to CommonJS in memory; no generated test artifacts.
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = function load(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } });
  module._compile(outputText, filename);
};
require("../src/lib/backtest-engine.test.ts");
