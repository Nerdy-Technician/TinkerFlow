"use client";

import { useState } from "react";
import { formLinkNote } from "@/lib/forms/access";
import { staticChoices } from "@/lib/forms/parse";
import { showWhenOps, type FormAccess, type FormField, type FormOptions, type OperationChoice, type ShowWhenOp } from "@/lib/workflows/types";
import { FormPreview } from "./form-preview";
import { AppMark } from "./app-mark";
import { Icon } from "./ui";

const fieldTypes: { value: FormField["type"]; label: string; short: string }[] = [
  { value: "text", label: "Text", short: "Text" },
  { value: "textarea", label: "Long text", short: "Long" },
  { value: "email", label: "Email", short: "Email" },
  { value: "number", label: "Number", short: "Number" },
  { value: "date", label: "Date", short: "Date" },
  { value: "time", label: "Time", short: "Time" },
  { value: "datetime", label: "Date and time", short: "When" },
  { value: "url", label: "Web address", short: "URL" },
  { value: "tel", label: "Phone", short: "Phone" },
  { value: "rating", label: "Rating 1–5", short: "Rating" },
  { value: "password", label: "Password", short: "Secret" },
  { value: "checkbox", label: "Checkbox", short: "Check" },
  { value: "select", label: "Dropdown", short: "List" },
  { value: "multiselect", label: "Multi-select", short: "Multi" },
  { value: "radio", label: "Choice", short: "Choice" },
  { value: "file", label: "File", short: "File" },
  { value: "hidden", label: "Hidden", short: "Hidden" },
  { value: "user", label: "Person", short: "Person" },
  { value: "tenant", label: "Tenant", short: "Tenant" },
  { value: "heading", label: "Heading", short: "Heading" },
];

const fieldMarks: Record<FormField["type"], string> = {
  text: "M3.5 4.5h9M3.5 8h6.5M3.5 11.5h9",
  textarea: "M3.5 3.2h9M3.5 6.2h9M3.5 9.2h9M3.5 12.2h5.5",
  email: "M2.8 4.4h10.4v7.2H2.8zM3 4.8l5 3.4 5-3.4",
  number: "M6.2 3v10M9.8 3v10M3.6 6.4h8.8M3.6 9.8h8.8",
  date: "M3.2 4.6h9.6v8H3.2zM3.2 7.4h9.6M6 3v2.6M10 3v2.6",
  password: "M5.2 7.2V5.4a2.8 2.8 0 0 1 5.6 0v1.8M4 7.2h8v5.4H4z",
  checkbox: "M3.4 3.4h9.2v9.2H3.4zM5.3 8.1l1.7 1.7 3.4-3.6",
  select: "M3.2 4h9.6v8H3.2zM6.2 9.2 8 11l1.8-1.8",
  multiselect: "M3.2 4.2h2v2h-2zM6.6 5.2h6.2M3.2 9.6h2v2h-2zM6.6 10.6h6.2",
  radio: "M8 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  file: "M4.2 2.4h4.6l3 3v8.2H4.2zM8.6 2.6v3h3",
  hidden: "M2.2 8s2.2-3.4 5.8-3.4S13.8 8 13.8 8 11.6 11.4 8 11.4 2.2 8 2.2 8zM3.2 3.2l9.6 9.6",
  user: "M8 8.1a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM3.8 13.2c.5-2.1 2.1-3.2 4.2-3.2s3.7 1.1 4.2 3.2",
  tenant: "M3 13.4V4.2h6.2v9.2M9.2 7.2H13v6.2M5 6.4h2M5 8.8h2M10.4 9.4h1.4M10.4 11.4h1.4",
  heading: "M4 3.2v9.6M12 3.2v9.6M4 8h8",
  time: "M8 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8 5.4V8l1.8 1.2",
  datetime: "M3.2 4.6h9.6v8H3.2zM3.2 7.4h9.6M6 3v2.6M10 3v2.6M8 9v1.6h1.4",
  url: "M6.6 9.4l2.8-2.8M7 5.2l1-1a2.4 2.4 0 0 1 3.4 3.4l-1 1M9 10.8l-1 1a2.4 2.4 0 0 1-3.4-3.4l1-1",
  tel: "M4.2 2.8h2l1 2.6-1.4 1a6.6 6.6 0 0 0 3.8 3.8l1-1.4 2.6 1v2a1.2 1.2 0 0 1-1.2 1.2A9.8 9.8 0 0 1 3 4a1.2 1.2 0 0 1 1.2-1.2z",
  rating: "M8 2.8l1.6 3.3 3.6.5-2.6 2.5.6 3.6L8 11l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z",
};

const showWhenLabels: Record<ShowWhenOp, string> = {
  equals: "equals",
  not_equals: "doesn't equal",
  contains: "contains",
  one_of: "is one of",
  empty: "is empty",
  not_empty: "is filled in",
};

const choiceTypes = new Set<FormField["type"]>(["select", "radio", "multiselect"]);

export function FormDesigner({
  name,
  title,
  onTitle,
  intro,
  submitLabel,
  fields,
  people,
  tenants,
  stepCount,
  focus,
  onFocus,
  onChange,
}: {
  name: string;
  title?: string;
  onTitle: (title: string) => void;
  intro?: string;
  submitLabel?: string;
  fields: FormField[];
  people: { label: string; value: string }[];
  tenants: { label: string; value: string }[];
  stepCount: number;
  focus: number | "settings";
  onFocus: (focus: number | "settings") => void;
  onChange: (fields: FormField[]) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    onChange(next);
    onFocus(target);
  }

  function dropOn(index: number) {
    if (drag === null || drag === index) return;
    const next = [...fields];
    const [item] = next.splice(drag, 1);
    if (!item) return;
    next.splice(index, 0, item);
    onChange(next);
    onFocus(index);
    setDrag(null);
  }

  function add(type: FormField["type"]) {
    const label = fieldTypes.find((item) => item.value === type)?.label ?? "Field";
    const key = type === "heading" ? `heading${fields.length + 1}` : `${type}${fields.length + 1}`;
    onChange([...fields, { key, label: type === "heading" ? "Section" : label, type, required: false, options: choiceTypes.has(type) ? "yes|Yes\nno|No" : undefined, prefill: type === "hidden" ? "value" : undefined }]);
    onFocus(fields.length);
  }

  return (
    <div className="flex h-full min-h-80">
      <div className="flex w-72 shrink-0 flex-col border-r border-line bg-surface">
        <div className="max-h-[calc(100%-7.5rem)] overflow-auto border-b border-line px-3 py-3">
          <span className="label">Add a field</span>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {fieldTypes.map((item) => (
              <button key={item.value} type="button" aria-label={item.label} title={item.label} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-md border border-line bg-sunken px-1 text-ink hover:border-ember hover:bg-ember/10" onClick={() => add(item.value)}>
                <FieldMark type={item.value} />
                <span className="max-w-full truncate text-[10px] leading-none text-muted">{item.short}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-2">
          {fields.map((field, index) => (
            <div
              key={index}
              className={`group flex items-center gap-1 rounded-md pr-1 ${focus === index ? "bg-ember/10" : "hover:bg-sunken"} ${drag === index ? "opacity-50" : ""}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => dropOn(index)}
            >
              <button
                type="button"
                draggable
                aria-label="Drag to reorder"
                className="cursor-grab px-1 text-[11px] text-muted"
                onDragStart={() => setDrag(index)}
                onDragEnd={() => setDrag(null)}
              >
                ⋮⋮
              </button>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-[13px]" onClick={() => onFocus(index)}>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-sunken text-ink">
                  <FieldMark type={field.type} className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{field.label || field.key || "Field"}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">{fieldTypes.find((item) => item.value === field.type)?.label}</span>
                </span>
              </button>
              <button type="button" className="btn btn-ghost btn-sm !px-1 text-muted" aria-label="Move field up" onClick={() => move(index, -1)}>
                ↑
              </button>
              <button type="button" className="btn btn-ghost btn-sm !px-1 text-muted" aria-label="Move field down" onClick={() => move(index, 1)}>
                ↓
              </button>
            </div>
          ))}
        </div>
        <button type="button" className={`flex items-center gap-2 border-t border-line px-3 py-2.5 text-left text-[13px] ${focus === "settings" ? "text-ember" : "text-ink hover:bg-sunken"}`} onClick={() => onFocus("settings")}>
          <Icon name="gear" className="h-3.5 w-3.5" />
          Form settings
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-sunken/40 p-8">
        <div className="mx-auto grid w-full max-w-lg gap-3">
          {stepCount === 0 ? (
            <p className="notice notice-warn">No steps yet. Someone can submit this form, and the run is queued with nothing to do. Add a step on the Workflow tab.</p>
          ) : null}
          <FormPreview
            name={name}
            title={title}
            onTitle={onTitle}
            intro={intro}
            submitLabel={submitLabel}
            fields={fields.length > 0 ? fields : [{ key: "input", label: "Input", type: "textarea", required: true }]}
            choices={fields.map((field) => {
              if (choiceTypes.has(field.type)) return staticChoices(field.options ?? "");
              if (field.type === "user") return people;
              if (field.type === "tenant") return tenants;
              return [];
            })}
            selected={typeof focus === "number" ? focus : undefined}
            onSelect={onFocus}
          />
          {fields.some((field) => choiceTypes.has(field.type) && field.operationId) ? <p className="text-center text-xs text-muted">Lists filled from an action load when someone opens the published form.</p> : null}
        </div>
      </div>
    </div>
  );
}

export function FormSettingsInspector({
  title,
  intro,
  submitLabel,
  success,
  access,
  wait,
  publishedUrl,
  stepCount,
  tenantName,
  onChange,
}: {
  title: string;
  intro: string;
  submitLabel: string;
  success: string;
  access: FormAccess;
  wait: boolean;
  publishedUrl?: string;
  stepCount: number;
  tenantName?: string;
  onChange: (patch: Partial<FormOptions>) => void;
}) {
  const linkNote = formLinkNote(publishedUrl);
  return (
    <div>
      <div className="border-b border-line px-4 py-3">
        <p className="eyebrow">Form</p>
        <h2 className="text-sm font-semibold">What people see</h2>
      </div>
      <div className="grid gap-3 p-4">
        <label className="grid gap-1.5">
          <span className="label">Title</span>
          <input className="field" aria-label="Title" value={title} placeholder="Uses the workflow name until you set one" onChange={(event) => onChange({ title: event.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Introduction</span>
          <textarea className="field" rows={3} value={intro} placeholder="Tell them what this form is for." onChange={(event) => onChange({ intro: event.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Button</span>
          <input className="field" value={submitLabel} placeholder="Submit" onChange={(event) => onChange({ submit: event.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">After submit</span>
          <textarea className="field" rows={2} value={success} placeholder="Thanks. The request is queued." onChange={(event) => onChange({ success: event.target.value })} />
        </label>
        <label className="flex items-start gap-2 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={wait} onChange={(event) => onChange({ wait: event.target.checked })} />
          <span>
            Show the workflow result
            <span className="hint block">Waits for the run. A Respond step can say “Ticket #1234 created”. Without one, people only see that it finished.</span>
          </span>
        </label>
        <label className="grid gap-1.5">
          <span className="label">Who can open this</span>
          <select className="field" aria-label="Who can open this" value={access} onChange={(event) => onChange({ access: event.target.value as FormAccess })}>
            <option value="public">Anyone with the link</option>
            <option value="signed_in">People signed in to TinkerFlow</option>
            <option value="tenant">People on this form’s tenant</option>
          </select>
          {access === "public" ? <p className="hint">No account needed. Person and tenant lists stay empty on a public link.</p> : null}
          {access === "signed_in" ? <p className="hint">Opening the link sends someone to sign in, then back here.</p> : null}
          {access === "tenant" ? <p className="hint">{tenantName ? `Only members of ${tenantName}, plus admins.` : "Choose the tenant on the Workflow tab. Until then, only an admin can open the link."}</p> : null}
        </label>
        {publishedUrl ? (
          <div className="grid gap-2">
            <p className="hint break-all">Published at {publishedUrl}</p>
            {stepCount === 0 ? <p className="notice notice-warn">No steps yet. Submitting queues a run and nothing runs.</p> : null}
            {linkNote ? <p className="notice notice-warn">{linkNote}</p> : null}
          </div>
        ) : (
          <p className="hint">Save the workflow to publish the form.</p>
        )}
        <p className="hint">Folder, tenant, and worker pool stay on the Workflow tab.</p>
      </div>
    </div>
  );
}

export function FormFieldInspector({
  field,
  fields,
  operations,
  workflows = [],
  onChange,
  onRemove,
  onDuplicate,
}: {
  field: FormField;
  fields: FormField[];
  operations: OperationChoice[];
  workflows?: { id: string; name: string }[];
  onChange: (patch: Partial<FormField>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const textLike = field.type === "text" || field.type === "textarea" || field.type === "email" || field.type === "password";
  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="eyebrow">Field</p>
          <h2 className="truncate text-sm font-semibold">{field.label || field.key || "Field"}</h2>
        </div>
        <div className="flex gap-1">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate}>
            Duplicate
          </button>
          <button type="button" className="btn btn-ghost btn-sm hover:!text-bad" onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
      <div className="grid gap-3 p-4">
        {field.type === "hidden" ? null : (
          <label className="grid gap-1.5">
            <span className="label">Label</span>
            <input className="field" value={field.label} onChange={(event) => onChange({ label: event.target.value })} />
          </label>
        )}
        <label className="grid gap-1.5">
          <span className="label">Key</span>
          <input className="field font-mono" aria-label="Field key" value={field.key} onChange={(event) => onChange({ key: event.target.value })} />
          <span className="hint">The workflow reads this as {`{{trigger.body.${field.key || "key"}}}`}.</span>
        </label>
        <label className="grid gap-1.5">
          <span className="label">Type</span>
          <select className="field" aria-label="Field type" value={field.type} onChange={(event) => onChange({ type: event.target.value as FormField["type"] })}>
            {fieldTypes.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {field.type === "heading" ? null : (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={field.required} onChange={(event) => onChange({ required: event.target.checked })} />
            Required
          </label>
        )}
        {field.type === "heading" || field.type === "checkbox" || field.type === "radio" || field.type === "hidden" || field.type === "file" || field.type === "user" || field.type === "tenant" || field.type === "multiselect" ? null : (
          <label className="grid gap-1.5">
            <span className="label">Placeholder</span>
            <input className="field" value={field.placeholder ?? ""} onChange={(event) => onChange({ placeholder: event.target.value })} />
          </label>
        )}
        {field.type === "hidden" ? null : (
          <label className="grid gap-1.5">
            <span className="label">{field.type === "heading" ? "Text under the heading" : "Help"}</span>
            <input className="field" value={field.help ?? ""} onChange={(event) => onChange({ help: event.target.value })} />
          </label>
        )}
        {field.type === "heading" ? null : field.type === "checkbox" ? (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={field.defaultValue === "yes"} onChange={(event) => onChange({ defaultValue: event.target.checked ? "yes" : "" })} />
            Checked by default
          </label>
        ) : field.type === "hidden" ? (
          <HiddenPrefill field={field} onChange={onChange} />
        ) : field.type === "file" ? null : (
          <label className="grid gap-1.5">
            <span className="label">Default</span>
            <input className="field" value={field.defaultValue ?? ""} onChange={(event) => onChange({ defaultValue: event.target.value })} />
          </label>
        )}
        {textLike ? <TextRules field={field} onChange={onChange} /> : null}
        {field.type === "number" ? <NumberRules field={field} onChange={onChange} /> : null}
        {field.type === "heading" || field.type === "hidden" ? null : <ShowWhen field={field} fields={fields} onChange={onChange} />}
        {choiceTypes.has(field.type) ? <DropdownSource field={field} operations={operations} workflows={workflows} onChange={onChange} /> : null}
        {field.type === "user" || field.type === "tenant" ? <p className="hint">The list is the people or tenants the opener is allowed to see. On a public form it stays empty.</p> : null}
        {field.type === "password" ? <p className="hint">The value is stored on the run with the other answers. It is not shown in this preview.</p> : null}
        {field.type === "file" ? <p className="hint">Up to 4 MB. The workflow receives the file name, type, and contents.</p> : null}
      </div>
    </div>
  );
}

function HiddenPrefill({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const prefill = field.prefill ?? "value";
  return (
    <div className="grid gap-1.5">
      <span className="label">Value</span>
      <select className="field" aria-label="Hidden value source" value={prefill} onChange={(event) => onChange({ prefill: event.target.value as FormField["prefill"] })}>
        <option value="value">A fixed value</option>
        <option value="query">From the link</option>
        <option value="tenant">The tenant</option>
      </select>
      {prefill === "value" ? <input className="field" aria-label="Hidden value" value={field.defaultValue ?? ""} placeholder="Prefilled value" onChange={(event) => onChange({ defaultValue: event.target.value })} /> : null}
      {prefill === "query" ? <p className="hint">{`Add ?${field.key || "key"}=value to the published link.`}</p> : null}
      {prefill === "tenant" ? <p className="hint">Uses this form’s tenant, or the opener’s tenant when they belong to exactly one.</p> : null}
    </div>
  );
}

function TextRules({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const rules = field.validate ?? {};
  function setRule(patch: Partial<NonNullable<FormField["validate"]>>) {
    onChange({ validate: { ...rules, ...patch } });
  }
  return (
    <div className="grid gap-2 border-t border-line pt-3">
      <span className="label">Limits</span>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1.5">
          <span className="hint">Min length</span>
          <input className="field" aria-label="Min length" inputMode="numeric" value={rules.minLength ?? ""} onChange={(event) => setRule({ minLength: numberOrEmpty(event.target.value) })} />
        </label>
        <label className="grid gap-1.5">
          <span className="hint">Max length</span>
          <input className="field" aria-label="Max length" inputMode="numeric" value={rules.maxLength ?? ""} onChange={(event) => setRule({ maxLength: numberOrEmpty(event.target.value) })} />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className="hint">Pattern</span>
        <input className="field font-mono" aria-label="Pattern" placeholder="^[A-Z]{3}$" value={rules.pattern ?? ""} onChange={(event) => setRule({ pattern: event.target.value })} />
      </label>
    </div>
  );
}

function NumberRules({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const rules = field.validate ?? {};
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
      <label className="grid gap-1.5">
        <span className="label">Min</span>
        <input className="field" aria-label="Minimum" inputMode="decimal" value={rules.min ?? ""} onChange={(event) => onChange({ validate: { ...rules, min: numberOrEmpty(event.target.value) } })} />
      </label>
      <label className="grid gap-1.5">
        <span className="label">Max</span>
        <input className="field" aria-label="Maximum" inputMode="decimal" value={rules.max ?? ""} onChange={(event) => onChange({ validate: { ...rules, max: numberOrEmpty(event.target.value) } })} />
      </label>
    </div>
  );
}

function FieldMark({ type, className = "h-5 w-5" }: { type: FormField["type"]; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={fieldMarks[type]} />
    </svg>
  );
}

function numberOrEmpty(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : undefined;
}

function ShowWhen({ field, fields, onChange }: { field: FormField; fields: FormField[]; onChange: (patch: Partial<FormField>) => void }) {
  const others = fields.filter((item) => item.key && item.key !== field.key && item.type !== "heading" && item.type !== "hidden");
  return (
    <div className="grid gap-1.5 border-t border-line pt-3">
      <span className="label">Show this field when</span>
      <select className="field" aria-label="Show when field" value={field.showWhen?.field ?? ""} onChange={(event) => onChange({ showWhen: event.target.value ? { field: event.target.value, equals: field.showWhen?.equals ?? "", op: field.showWhen?.op } : undefined })}>
        <option value="">Always</option>
        {others.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label || item.key}
          </option>
        ))}
      </select>
      {field.showWhen?.field ? (
        <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-1.5">
          <select
            className="field"
            aria-label="Comparison"
            value={field.showWhen.op ?? "equals"}
            onChange={(event) => onChange({ showWhen: { field: field.showWhen?.field ?? "", equals: field.showWhen?.equals ?? "", op: event.target.value as ShowWhenOp } })}
          >
            {showWhenOps.map((op) => (
              <option key={op} value={op}>
                {showWhenLabels[op]}
              </option>
            ))}
          </select>
          {field.showWhen.op === "empty" || field.showWhen.op === "not_empty" ? null : (
            <input
              className="field"
              aria-label="Show when value"
              placeholder={field.showWhen.op === "one_of" ? "a, b, c" : "value"}
              value={field.showWhen.equals}
              onChange={(event) => onChange({ showWhen: { field: field.showWhen?.field ?? "", equals: event.target.value, op: field.showWhen?.op } })}
            />
          )}
        </div>
      ) : null}
      <p className="hint">A checkbox is yes when it is checked. A multi-select contains each picked value. Hidden required fields are not required.</p>
    </div>
  );
}

function DropdownSource({ field, operations, workflows, onChange }: { field: FormField; operations: OperationChoice[]; workflows: { id: string; name: string }[]; onChange: (patch: Partial<FormField>) => void }) {
  const [query, setQuery] = useState("");
  const gets = operations.filter((operation) => operation.method.toUpperCase() === "GET" && !operation.path.includes("{"));
  const needle = query.trim().toLowerCase();
  const shown = gets.filter((operation) => !needle || `${operation.integrationName} ${operation.path} ${operation.summary}`.toLowerCase().includes(needle)).slice(0, 30);
  const current = gets.find((operation) => operation.id === field.operationId);

  return (
    <div className="grid gap-3 border-t border-line pt-3">
      <label className="grid gap-1.5">
        <span className="label">Choices</span>
        <textarea className="field font-mono" aria-label="Dropdown choices" rows={4} placeholder={"one per line\nor value|Label"} value={field.options ?? ""} onChange={(event) => onChange({ options: event.target.value })} />
      </label>
      <div className="grid gap-1.5">
        <label htmlFor="options-workflow" className="label">
          Fill from a workflow
        </label>
        <select id="options-workflow" className="field" value={field.optionsWorkflowId ?? ""} onChange={(event) => onChange({ optionsWorkflowId: event.target.value })}>
          <option value="">None</option>
          {workflows.map((workflow) => (
            <option key={workflow.id} value={workflow.id}>
              {workflow.name}
            </option>
          ))}
        </select>
        <p className="hint">
          Runs when someone opens the form (answers are kept for a minute). It should return a list, a list named options, or an output that is a list; items can be text or objects read with the label and value paths below. Takes priority over an action.
        </p>
      </div>
      <div className="grid gap-1.5">
        <span className="label">Fill from an action</span>
        {current ? (
          <p className="flex items-center gap-2 text-[13px]">
            <AppMark src={current.iconSrc} name={current.integrationName} className="h-5 w-5" />
            <span className="min-w-0 truncate">
              {current.integrationName} <span className="font-mono text-xs text-muted">{current.path}</span>
            </span>
            <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => onChange({ operationId: "" })}>
              Clear
            </button>
          </p>
        ) : (
          <p className="hint">Pick a GET action, such as a list of clients or agents. The lines above are used until that call returns rows.</p>
        )}
        <input className="field" aria-label="Search app actions" placeholder="Search actions" value={query} onChange={(event) => setQuery(event.target.value)} />
        <ul className="max-h-40 overflow-auto rounded-md border border-line">
          {shown.length === 0 ? <li className="px-2 py-2 text-xs text-muted">No GET actions match.</li> : null}
          {shown.map((operation) => (
            <li key={operation.id}>
              <button type="button" className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-[13px] hover:bg-sunken ${operation.id === field.operationId ? "bg-ember/10" : ""}`} onClick={() => onChange({ operationId: operation.id })}>
                <AppMark src={operation.iconSrc} name={operation.integrationName} className="h-4 w-4" />
                <span className="min-w-0">
                  <span className="block truncate">{operation.integrationName}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">{operation.path}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1.5">
          <span className="label">Label path</span>
          <input className="field font-mono" aria-label="Label path" placeholder="name" value={field.labelPath ?? ""} onChange={(event) => onChange({ labelPath: event.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Value path</span>
          <input className="field font-mono" aria-label="Value path" placeholder="id" value={field.valuePath ?? ""} onChange={(event) => onChange({ valuePath: event.target.value })} />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className="label">Items path</span>
        <input className="field font-mono" aria-label="Items path" placeholder="data" value={field.itemsPath ?? ""} onChange={(event) => onChange({ itemsPath: event.target.value })} />
        <span className="hint">Leave blank when the response is a list, or name the array inside it.</span>
      </label>
    </div>
  );
}
