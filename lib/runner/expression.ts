// What goes between {{ and }}: a path or a literal, then any number of filters.
//   {{ steps.get.json.name | upper }}
//   {{ trigger.body.tags | join(", ") | default("none") }}
//   {{ steps.list.json | where("status", "open") | length }}
// Paths use dots or brackets (items.0.id, items[0].id). Arguments are literals or paths.
// Runs the same in the worker and in the editor's live preview, so it uses no Node APIs.

export type ExpressionScope = Record<string, unknown>;
type Filter = { describe: string; example: string; run: (value: unknown, args: unknown[]) => unknown };

const NUMBER = /^-?\d+(\.\d+)?$/;
const PATH = /^[A-Za-z_$][\w$-]*(\.[\w$-]+|\[\d+\]|\[["'][^"']*["']\])*$/;

export class ExpressionError extends Error {}

export function evaluateExpression(source: string, scope: ExpressionScope): { found: boolean; value: unknown } {
  const [head, ...filters] = splitOutside(source, "|").map((part) => part.trim());
  if (!head) throw new ExpressionError("Expected a value before the first |");
  let current = operand(head, scope);
  for (const call of filters) {
    const match = call.match(/^([a-z_][a-z0-9_]*)\s*(?:\((.*)\))?$/i);
    if (!match) throw new ExpressionError(`Can't read the filter "${call}"`);
    const name = match[1]!.toLowerCase();
    const filter = filters_[name];
    if (!filter) throw new ExpressionError(`Unknown filter "${name}"`);
    const args = match[2]?.trim() ? splitOutside(match[2], ",").map((arg) => operand(arg.trim(), scope).value) : [];
    current = { found: true, value: filter.run(current.value, args) };
  }
  return current;
}

function operand(text: string, scope: ExpressionScope): { found: boolean; value: unknown } {
  if (/^("[\s\S]*"|'[\s\S]*')$/.test(text)) return { found: true, value: unquote(text) };
  if (NUMBER.test(text)) return { found: true, value: Number(text) };
  if (text === "true" || text === "false") return { found: true, value: text === "true" };
  if (text === "null") return { found: true, value: null };
  if (text === "now") return { found: true, value: new Date().toISOString() };
  if (!PATH.test(text)) throw new ExpressionError(`Can't read "${text}". Use a path like steps.get.json.id, or quote text.`);
  return lookupPath(text, scope);
}

export function lookupPath(path: string, scope: ExpressionScope): { found: boolean; value: unknown } {
  const parts = path.match(/[^.[\]"']+/g) ?? [];
  let current: unknown = scope;
  for (const part of parts) {
    if (current == null || typeof current !== "object" || !(part in current)) return { found: false, value: undefined };
    current = (current as Record<string, unknown>)[part];
  }
  return { found: true, value: current };
}

// Splits on a separator that isn't inside quotes or brackets.
function splitOutside(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth -= 1;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  if (quote) throw new ExpressionError("A quote isn't closed");
  parts.push(text.slice(start));
  return parts;
}

function unquote(text: string): string {
  return text.slice(1, -1).replace(/\\(["'\\])/g, "$1").replace(/\\n/g, "\n");
}

const text = (value: unknown) => (value == null ? "" : typeof value === "string" ? value : typeof value === "object" ? JSON.stringify(value) : String(value));
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value]);
const field = (item: unknown, path: unknown) => (path == null || path === "" ? item : lookupPath(String(path), (item ?? {}) as ExpressionScope).value);
const num = (value: unknown) => (typeof value === "number" ? value : Number(text(value).trim()));

function utf8ToBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToUtf8(value: string): string {
  const binary = atob(value.trim());
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

function formatDate(value: unknown, pattern: unknown): string {
  const date = value == null || value === "" ? new Date() : typeof value === "number" ? new Date(value < 1e12 ? value * 1000 : value) : new Date(text(value));
  if (Number.isNaN(date.getTime())) throw new ExpressionError(`"${text(value)}" isn't a date`);
  if (pattern == null || pattern === "") return date.toISOString();
  const pad = (number: number, size = 2) => String(number).padStart(size, "0");
  const tokens: Record<string, string> = {
    YYYY: String(date.getUTCFullYear()),
    MM: pad(date.getUTCMonth() + 1),
    DD: pad(date.getUTCDate()),
    HH: pad(date.getUTCHours()),
    mm: pad(date.getUTCMinutes()),
    ss: pad(date.getUTCSeconds()),
  };
  return String(pattern).replace(/YYYY|MM|DD|HH|mm|ss/g, (token) => tokens[token]!);
}

const filters_: Record<string, Filter> = {
  default: { describe: "Use a fallback when the value is missing or empty.", example: '| default("n/a")', run: (value, [fallback]) => (value == null || value === "" ? fallback : value) },
  upper: { describe: "Upper case.", example: "| upper", run: (value) => text(value).toUpperCase() },
  lower: { describe: "Lower case.", example: "| lower", run: (value) => text(value).toLowerCase() },
  title: { describe: "Capitalise each word.", example: "| title", run: (value) => text(value).toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase()) },
  trim: { describe: "Remove spaces at both ends.", example: "| trim", run: (value) => text(value).trim() },
  replace: { describe: "Replace every match.", example: '| replace("-", " ")', run: (value, [from, to]) => text(value).split(text(from)).join(text(to)) },
  split: { describe: "Turn text into a list.", example: '| split(",")', run: (value, [separator]) => text(value).split(separator == null ? "," : text(separator)) },
  truncate: { describe: "Cut to a length, adding …", example: "| truncate(40)", run: (value, [length]) => { const limit = num(length ?? 80); const source = text(value); return source.length > limit ? `${source.slice(0, Math.max(0, limit - 1))}…` : source; } },
  urlencode: { describe: "Encode for a URL.", example: "| urlencode", run: (value) => encodeURIComponent(text(value)) },
  b64encode: { describe: "Base64-encode text.", example: "| b64encode", run: (value) => utf8ToBase64(text(value)) },
  b64decode: { describe: "Decode base64 text.", example: "| b64decode", run: (value) => base64ToUtf8(text(value)) },
  number: { describe: "Convert to a number.", example: "| number", run: (value) => { const result = num(value); if (Number.isNaN(result)) throw new ExpressionError(`"${text(value)}" isn't a number`); return result; } },
  int: { describe: "Convert to a whole number.", example: "| int", run: (value) => Math.trunc(num(value)) || 0 },
  round: { describe: "Round, to a number of decimals.", example: "| round(2)", run: (value, [places]) => { const factor = 10 ** num(places ?? 0); return Math.round(num(value) * factor) / factor; } },
  abs: { describe: "Absolute value.", example: "| abs", run: (value) => Math.abs(num(value)) },
  bool: { describe: "True or false. Empty, 0, false and no are false.", example: "| bool", run: (value) => !(value == null || value === false || value === 0 || ["", "0", "false", "no", "off"].includes(text(value).trim().toLowerCase())) },
  length: { describe: "Items in a list, keys in an object, or characters in text.", example: "| length", run: (value) => (Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : text(value).length) },
  first: { describe: "The first item.", example: "| first", run: (value) => (typeof value === "string" ? value[0] : list(value)[0]) ?? null },
  last: { describe: "The last item.", example: "| last", run: (value) => (typeof value === "string" ? value.at(-1) : list(value).at(-1)) ?? null },
  join: { describe: "Join a list into text.", example: '| join(", ")', run: (value, [separator]) => list(value).map(text).join(separator == null ? "," : text(separator)) },
  keys: { describe: "An object's keys.", example: "| keys", run: (value) => (value && typeof value === "object" ? Object.keys(value) : []) },
  values: { describe: "An object's values.", example: "| values", run: (value) => (value && typeof value === "object" ? Object.values(value) : []) },
  map: { describe: "Pick one field from each item.", example: '| map("email")', run: (value, [path]) => list(value).map((item) => field(item, path)) },
  where: { describe: "Keep items whose field equals a value (or is truthy).", example: '| where("status", "open")', run: (value, args) => list(value).filter((item) => (args.length > 1 ? text(field(item, args[0])) === text(args[1]) : Boolean(field(item, args[0])))) },
  sort: { describe: "Sort, by a field if given.", example: '| sort("name")', run: (value, [path]) => [...list(value)].sort((a, b) => { const left = field(a, path); const right = field(b, path); return typeof left === "number" && typeof right === "number" ? left - right : text(left).localeCompare(text(right)); }) },
  reverse: { describe: "Reverse a list or text.", example: "| reverse", run: (value) => (typeof value === "string" ? [...value].reverse().join("") : [...list(value)].reverse()) },
  unique: { describe: "Drop repeated items.", example: "| unique", run: (value) => { const seen = new Set<string>(); return list(value).filter((item) => { const key = text(item); if (seen.has(key)) return false; seen.add(key); return true; }); } },
  sum: { describe: "Add up numbers, or a field of each item.", example: '| sum("amount")', run: (value, [path]) => list(value).reduce<number>((total, item) => total + (num(field(item, path)) || 0), 0) },
  min: { describe: "The smallest number.", example: "| min", run: (value) => Math.min(...list(value).map(num)) },
  max: { describe: "The largest number.", example: "| max", run: (value) => Math.max(...list(value).map(num)) },
  slice: { describe: "Part of a list or text.", example: "| slice(0, 5)", run: (value, [start, end]) => (typeof value === "string" ? value.slice(num(start ?? 0), end == null ? undefined : num(end)) : list(value).slice(num(start ?? 0), end == null ? undefined : num(end))) },
  flatten: { describe: "Turn a list of lists into one list.", example: "| flatten", run: (value) => list(value).flat() },
  contains: { describe: "True when a list or text contains the value.", example: '| contains("admin")', run: (value, [needle]) => (typeof value === "string" ? value.includes(text(needle)) : list(value).some((item) => text(item) === text(needle))) },
  json: { describe: "Write as JSON text.", example: "| json", run: (value) => JSON.stringify(value ?? null) },
  fromjson: { describe: "Read JSON text.", example: "| fromjson", run: (value) => { try { return JSON.parse(text(value)); } catch { throw new ExpressionError("That text isn't valid JSON"); } } },
  date: { describe: "Format a date or timestamp in UTC (YYYY MM DD HH mm ss).", example: '| date("YYYY-MM-DD")', run: (value, [pattern]) => formatDate(value, pattern) },
};

export const expressionFilters = Object.entries(filters_).map(([name, filter]) => ({ name, describe: filter.describe, example: filter.example }));
