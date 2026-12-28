import { useMemo, useRef, useState } from "react";
import { expressionFilters } from "@/lib/runner/expression";
import { renderTemplate, type TemplateContext } from "@/lib/runner/template";
import { samplePaths, suggestAt, type Suggestion } from "@/lib/workflows/expression-help";

// Try an expression against the sample input and pinned step results, with autocomplete for
// paths and filters. Nothing runs on the server; this is the same renderer the worker uses.
export function ExpressionTester({ scope }: { scope: TemplateContext }) {
  const [text, setText] = useState('{{ trigger.body | keys | join(", ") }}');
  const [cursor, setCursor] = useState(text.length);
  const [active, setActive] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const paths = useMemo(() => samplePaths(scope as Record<string, unknown>), [scope]);
  const suggestions = suggestAt(text, cursor, paths);

  let result: { ok: true; value: unknown } | { ok: false; error: string };
  try {
    result = { ok: true, value: renderTemplate(text, scope) };
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : "That expression didn't work." };
  }

  const accept = (suggestion: Suggestion) => {
    const next = text.slice(0, suggestion.from) + suggestion.insert + text.slice(cursor);
    const position = suggestion.from + suggestion.insert.length;
    setText(next);
    setCursor(position);
    setActive(0);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(position, position);
    });
  };

  return (
    <section className="mb-4 grid gap-2">
      <label htmlFor="expression-tester" className="label">
        Try an expression
      </label>
      <div className="relative">
        <textarea
          id="expression-tester"
          ref={field}
          rows={3}
          spellCheck={false}
          className="field font-mono !text-xs"
          value={text}
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls="expression-suggestions"
          aria-autocomplete="list"
          onChange={(event) => {
            setText(event.target.value);
            setCursor(event.target.selectionStart);
            setActive(0);
          }}
          onSelect={(event) => setCursor(event.currentTarget.selectionStart)}
          onKeyDown={(event) => {
            if (suggestions.length === 0) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive((current) => (current + (event.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
            } else if (event.key === "Tab" || event.key === "Enter") {
              event.preventDefault();
              accept(suggestions[active] ?? suggestions[0]!);
            } else if (event.key === "Escape") {
              setCursor(-1);
            }
          }}
        />
        {suggestions.length > 0 ? (
          <ul id="expression-suggestions" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-md border border-line bg-surface py-1 shadow-lg">
            {suggestions.map((suggestion, index) => (
              <li key={suggestion.label} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  className={`grid w-full px-2.5 py-1 text-left ${index === active ? "bg-ember/10" : "hover:bg-sunken"}`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    accept(suggestion);
                  }}
                >
                  <span className="truncate font-mono text-xs">{suggestion.label}</span>
                  {suggestion.detail ? <span className="truncate text-[11px] text-muted">{suggestion.detail}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {result.ok ? (
        <pre className="code max-h-48 !p-2 !text-[11px]" aria-live="polite">
          {typeof result.value === "string" ? result.value || "(empty text)" : JSON.stringify(result.value, null, 2)}
        </pre>
      ) : (
        <p className="notice notice-bad !text-xs" aria-live="polite">
          {result.error}
        </p>
      )}
      <p className="hint">Uses the sample input from the toolbar and any pinned step results. Type a | for filters; Tab or Enter picks a suggestion.</p>
      <details className="rounded-md border border-line">
        <summary className="cursor-pointer px-2.5 py-1.5 text-xs font-medium">All filters ({expressionFilters.length})</summary>
        <dl className="grid gap-1.5 border-t border-line p-2.5">
          {expressionFilters.map((filter) => (
            <div key={filter.name}>
              <dt className="font-mono text-[11px] text-ember">{filter.example}</dt>
              <dd className="text-[11px] text-muted">{filter.describe}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
