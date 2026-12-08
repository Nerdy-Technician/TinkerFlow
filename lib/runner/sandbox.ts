import { getQuickJS, shouldInterruptAfterDeadline, type QuickJSWASMModule } from "quickjs-emscripten";

const MAX_CODE = 16_000;
const MEMORY_LIMIT = 32 * 1024 * 1024;
const STACK_LIMIT = 512 * 1024;
const TIME_LIMIT_MS = 1000;

let engine: Promise<QuickJSWASMModule> | null = null;

// The step's code runs in a separate QuickJS engine compiled to WebAssembly.
// Only JSON crosses the boundary, so no Node object is ever reachable from it.
export async function runSandboxedJavaScript(source: string, input: unknown, item: unknown): Promise<unknown> {
  if (source.length > MAX_CODE) throw new Error("Code is longer than 16KB.");
  engine ??= getQuickJS();
  const quickjs = await engine;
  const runtime = quickjs.newRuntime();
  runtime.setMemoryLimit(MEMORY_LIMIT);
  runtime.setMaxStackSize(STACK_LIMIT);
  const deadline = Date.now() + TIME_LIMIT_MS;
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(deadline));
  const context = runtime.newContext();
  try {
    const program = [
      '"use strict";',
      `const input = JSON.parse(${JSON.stringify(JSON.stringify(input ?? null))});`,
      `const item = JSON.parse(${JSON.stringify(JSON.stringify(item ?? null))});`,
      "let __result = (function(){\n" + source + "\n})();",
      "let __json;",
      'try { __json = JSON.stringify(__result === undefined ? null : __result); } catch (error) { throw new Error("__not_json__"); }',
      'if (__json === undefined) throw new Error("__not_json__");',
      "__json;",
    ].join("\n");
    const result = context.evalCode(program, "code.js");
    if (result.error) {
      const failure = context.dump(result.error) as { name?: string; message?: string } | string;
      result.error.dispose();
      throw new Error(describeFailure(failure, Date.now() >= deadline));
    }
    const json = context.getString(result.value);
    result.value.dispose();
    return JSON.parse(json);
  } finally {
    context.dispose();
    runtime.dispose();
  }
}

function describeFailure(failure: { name?: string; message?: string } | string, pastDeadline: boolean): string {
  const message = typeof failure === "string" ? failure : (failure?.message ?? "");
  if (/interrupted/i.test(message) || (pastDeadline && !message)) return "Code took longer than 1 second.";
  if (/out of memory/i.test(message)) return "Code ran out of memory.";
  if (/stack overflow/i.test(message)) return "Code recursed too deeply.";
  if (message === "__not_json__") return "Code returned a value that isn't JSON.";
  return message || "Code failed";
}
