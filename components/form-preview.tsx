"use client";

import { useMemo, useState } from "react";
import { fieldRules, fieldVisible } from "@/lib/forms/parse";
import type { FormField } from "@/lib/workflows/types";

type Answer = string | string[];

export function FormPreview({
  name,
  title,
  onTitle,
  intro,
  submitLabel,
  fields,
  choices,
  seeds,
  selected,
  onSelect,
  named = false,
  showTitle = true,
}: {
  name: string;
  title?: string;
  onTitle?: (title: string) => void;
  intro?: string;
  submitLabel?: string;
  fields: FormField[];
  choices?: { label: string; value: string }[][];
  seeds?: Record<string, string>;
  selected?: number;
  onSelect?: (index: number) => void;
  named?: boolean;
  showTitle?: boolean;
}) {
  const [answers, setValues] = useState<Record<string, Answer>>(() => initialValues(fields, seeds));
  // Fields added after the first render start from their seeded default, without overwriting answers.
  const values = useMemo(() => {
    const seeded = initialValues(fields, seeds);
    const next = { ...answers };
    for (const field of fields) {
      if (next[field.key] === undefined) next[field.key] = seeded[field.key] ?? "";
    }
    return next;
  }, [answers, fields, seeds]);

  function setValue(key: string, value: Answer) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  const textValues = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : value]));
  const shownTitle = title?.trim() || name || "Untitled form";

  return (
    <div className="grid gap-4">
      {showTitle ? (
        <div>
          {onTitle ? (
            <input aria-label="Form title" className="w-full bg-transparent text-xl font-semibold outline-none placeholder:text-muted" placeholder={name || "Untitled form"} value={title ?? ""} onChange={(event) => onTitle(event.target.value)} />
          ) : (
            <h2 className="text-xl font-semibold">{shownTitle}</h2>
          )}
          <p className="mt-1 text-[13px] text-muted">{intro || "Submit this form to start the workflow."}</p>
        </div>
      ) : null}
      <div className="panel grid gap-3 p-5">
        {fields.map((field, index) => {
          if (!fieldVisible(field, textValues)) return null;
          if (field.type === "hidden" && named) {
            return <input key={`${field.key}-${index}`} type="hidden" name={field.key} value={textValues[field.key] ?? ""} />;
          }
          const options = choices?.[index] ?? [];
          return (
            <div key={`${field.key}-${index}`} className={`grid gap-1.5 rounded-md p-2 ${selected === index ? "ring-2 ring-ember" : ""} ${onSelect ? "cursor-pointer" : ""}`} onClick={onSelect ? () => onSelect(index) : undefined}>
              <FieldControl field={field} index={index} options={options} value={values[field.key] ?? ""} named={named} onChange={(value) => setValue(field.key, value)} />
            </div>
          );
        })}
        <button className="btn btn-primary" type={named ? "submit" : "button"}>
          {submitLabel || "Submit"}
        </button>
      </div>
    </div>
  );
}

function initialValues(fields: FormField[], seeds?: Record<string, string>): Record<string, Answer> {
  return Object.fromEntries(
    fields.map((field) => {
      const seeded = seeds?.[field.key];
      if (field.type === "multiselect") {
        const source = seeded ?? field.defaultValue ?? "";
        return [field.key, source.split(",").map((item) => item.trim()).filter(Boolean)];
      }
      if (field.type === "checkbox") return [field.key, (seeded ?? field.defaultValue) === "yes" ? "yes" : ""];
      if (field.type === "hidden" && seeded != null) return [field.key, seeded];
      return [field.key, seeded ?? field.defaultValue ?? ""];
    }),
  );
}

function FieldControl({
  field,
  index,
  options,
  value,
  named,
  onChange,
}: {
  field: FormField;
  index: number;
  options: { label: string; value: string }[];
  value: Answer;
  named: boolean;
  onChange: (value: Answer) => void;
}) {
  const text = Array.isArray(value) ? value.join(",") : value;
  const rules = fieldRules(field);
  const pattern = rules.pattern && compiles(rules.pattern) ? rules.pattern : undefined;
  if (field.type === "heading") {
    return (
      <div>
        <h3 className="text-sm font-semibold">{field.label || "Section"}</h3>
        {field.help ? <p className="mt-1 text-[13px] text-muted">{field.help}</p> : null}
      </div>
    );
  }
  if (field.type === "hidden") {
    return (
      <p className="text-xs text-muted">
        Hidden · {field.key || "field"} = {text || (field.prefill === "query" ? "from the link" : field.prefill === "tenant" ? "the tenant" : "(empty)")}
      </p>
    );
  }
  if (field.type === "checkbox") {
    return (
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" name={named ? field.key : undefined} value="yes" checked={text === "yes"} onChange={(event) => onChange(event.target.checked ? "yes" : "")} className="mt-0.5 accent-[var(--ember)]" />
        <span>
          {field.label || field.key}
          {field.required ? <span className="text-bad"> *</span> : null}
          {field.help ? <span className="hint block">{field.help}</span> : null}
        </span>
      </label>
    );
  }
  if (field.type === "rating") {
    return (
      <fieldset className="grid gap-1.5">
        <legend className="label">
          {field.label || field.key}
          {field.required ? <span className="text-bad"> *</span> : null}
        </legend>
        <div className="flex gap-1">
          {["1", "2", "3", "4", "5"].map((score) => (
            <label key={score} className="cursor-pointer">
              <input type="radio" name={named ? field.key || `rating-${index}` : undefined} value={score} checked={text === score} onChange={() => onChange(score)} required={named && field.required} className="peer sr-only" />
              <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line-strong font-mono text-sm text-muted peer-checked:border-ember peer-checked:bg-ember peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ember/40 hover:border-ember">
                {score}
              </span>
            </label>
          ))}
        </div>
        {field.help ? <p className="hint">{field.help}</p> : null}
      </fieldset>
    );
  }
  if (field.type === "radio") {
    return (
      <fieldset className="grid gap-1.5">
        <legend className="label">
          {field.label || field.key}
          {field.required ? <span className="text-bad"> *</span> : null}
        </legend>
        {options.length === 0 ? <p className="hint">Add choices, or fill this list from an action.</p> : null}
        {options.map((choice) => (
          <label key={choice.value} className="flex items-center gap-2 text-[13px]">
            <input type="radio" name={named ? field.key || `radio-${index}` : undefined} value={choice.value} checked={text === choice.value} onChange={() => onChange(choice.value)} className="accent-[var(--ember)]" />
            {choice.label}
          </label>
        ))}
        {field.help ? <p className="hint">{field.help}</p> : null}
      </fieldset>
    );
  }
  return (
    <>
      <label htmlFor={named ? field.key : undefined} className="label">
        {field.label || field.key || "Field"}
        {field.required ? <span className="text-bad"> *</span> : null}
      </label>
      {field.type === "textarea" ? (
        <textarea id={named ? field.key : undefined} name={named ? field.key : undefined} required={named && field.required} minLength={named ? rules.minLength : undefined} maxLength={named ? rules.maxLength : undefined} rows={4} placeholder={field.placeholder} value={text} onChange={(event) => onChange(event.target.value)} className="field" />
      ) : field.type === "select" || field.type === "multiselect" || field.type === "user" || field.type === "tenant" ? (
        <Listed field={field} options={options} value={value} named={named} onChange={onChange} />
      ) : field.type === "file" ? (
        <input id={named ? field.key : undefined} name={named ? field.key : undefined} type="file" required={named && field.required} className="field" />
      ) : (
        <input
          id={named ? field.key : undefined}
          name={named ? field.key : undefined}
          type={inputType(field.type)}
          required={named && field.required}
          min={named && field.type === "number" ? rules.min : undefined}
          max={named && field.type === "number" ? rules.max : undefined}
          minLength={named ? rules.minLength : undefined}
          maxLength={named ? rules.maxLength : undefined}
          pattern={named ? pattern : undefined}
          placeholder={field.placeholder}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          className="field"
          autoComplete={field.type === "password" ? "new-password" : undefined}
        />
      )}
      {field.help ? <p className="hint">{field.help}</p> : null}
    </>
  );
}

function Listed({
  field,
  options,
  value,
  named,
  onChange,
}: {
  field: FormField;
  options: { label: string; value: string }[];
  value: Answer;
  named: boolean;
  onChange: (value: Answer) => void;
}) {
  const multiple = field.type === "multiselect";
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const empty = options.length === 0;
  return (
    <>
      <select
        id={named ? field.key : undefined}
        name={named ? field.key : undefined}
        multiple={multiple}
        required={named && field.required && !empty}
        className={`field ${multiple ? "h-auto min-h-24 py-1" : ""}`}
        value={multiple ? selected : (selected[0] ?? "")}
        onChange={(event) => {
          if (!multiple) {
            onChange(event.target.value);
            return;
          }
          onChange([...event.target.selectedOptions].map((option) => option.value));
        }}
      >
        {multiple ? null : <option value="">{empty ? "No choices yet" : field.placeholder || "Choose"}</option>}
        {options.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
      {empty && (field.type === "user" || field.type === "tenant") ? <p className="hint">This list fills in for someone who is allowed to open the form. A public link leaves it empty.</p> : null}
      {empty && field.operationId ? <p className="hint">This list is filled from an action when the form is opened.</p> : null}
    </>
  );
}

function compiles(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

const htmlTypes: Partial<Record<FormField["type"], string>> = { number: "number", email: "email", date: "date", password: "password", url: "url", tel: "tel", time: "time", datetime: "datetime-local" };

function inputType(type: FormField["type"]): string {
  return htmlTypes[type] ?? "text";
}
