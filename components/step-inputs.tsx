"use client";

import { useState } from "react";
import { describeInputs, hasFreeformBody, readField, variableSuggestions, writeField, type InputField, type InputLocation } from "@/lib/workflows/inputs";
import type { OperationChoice } from "@/lib/workflows/types";

const fieldClass = "field";
const groups: { location: InputLocation; title: string }[] = [
  { location: "path", title: "Path" },
  { location: "query", title: "Query" },
  { location: "headers", title: "Headers" },
  { location: "body", title: "Body" },
];

export function StepInputs({
  operation,
  template,
  priorKeys,
  variableNames = [],
  samples = [],
  onChange,
}: {
  operation: OperationChoice | undefined;
  template: string;
  priorKeys: string[];
  variableNames?: string[];
  samples?: string[];
  onChange: (template: string) => void;
}) {
  const fields = operation ? describeInputs(operation.parameters, operation.requestBodySchema) : [];
  const [mode, setMode] = useState<"fields" | "json">(fields.length > 0 ? "fields" : "json");
  const [menu, setMenu] = useState<string | null>(null);
  const valid = isJsonObject(template);
  const variables = [...variableSuggestions(priorKeys, variableNames), ...samples];
  const showFields = mode === "fields" && valid;

  function setField(field: InputField, value: string) {
    const next = writeField(template, field, value);
    if (next !== null) onChange(next);
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow">Inputs</p>
        <div className="segmented !h-7">
          {(["fields", "json"] as const).map((item) => (
            <button
              key={item}
              type="button"
              data-active={mode === item}
              onClick={() => setMode(item)}
            >
              {item === "fields" ? "Fields" : "JSON"}
            </button>
          ))}
        </div>
      </div>

      {mode === "fields" && !valid ? <p className="notice notice-bad">Fix the JSON before using fields.</p> : null}
      {showFields && fields.length === 0 ? <p className="hint">This action has no declared inputs.</p> : null}

      {showFields
        ? groups.map((group) => {
            const inGroup = fields.filter((field) => field.location === group.location);
            if (inGroup.length === 0) return null;
            return (
              <fieldset key={group.location} className="grid gap-3 rounded-md border border-line p-3">
                <legend className="eyebrow px-1">{group.title}</legend>
                {inGroup.map((field) => {
                  const id = `input-${field.location}-${field.name}`;
                  const value = readField(template, field.location, field.name);
                  return (
                    <div key={id} className="grid gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor={id} className="truncate font-mono text-xs font-medium">
                          {field.name}
                          {field.required ? <span className="text-ember">*</span> : null}
                          <span className="ml-1.5 font-sans text-[11px] font-normal text-muted">{field.type}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setMenu(menu === id ? null : id)}
                          className={`rounded px-1.5 font-mono text-[11px] hover:bg-ember/10 hover:text-ember ${menu === id ? "bg-ember/10 text-ember" : "text-muted"}`}
                          title="Insert a variable"
                        >
                          {"{ }"}
                        </button>
                      </div>
                      {field.options.length > 0 && !value.includes("{{") ? (
                        <select id={id} className={fieldClass} value={value} onChange={(event) => setField(field, event.target.value)}>
                          <option value="">Not set</option>
                          {field.options.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={id}
                          className={`${fieldClass} ${value.includes("{{") ? "font-mono text-xs text-ember" : ""}`}
                          value={value}
                          onChange={(event) => setField(field, event.target.value)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const expression = event.dataTransfer.getData("text/plain");
                            if (expression) setField(field, expression);
                          }}
                        />
                      )}
                      {menu === id ? (
                        <div className="flex flex-wrap gap-1 rounded-md bg-sunken p-1.5">
                          {variables.map((variable) => (
                            <button
                              key={variable}
                              type="button"
                              draggable
                              onDragStart={(event) => event.dataTransfer.setData("text/plain", variable)}
                              onClick={() => {
                                setField(field, variable);
                                setMenu(null);
                              }}
                              className="token"
                            >
                              {variable}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {field.description ? <p className="hint">{field.description}</p> : null}
                    </div>
                  );
                })}
              </fieldset>
            );
          })
        : null}

      {showFields && operation && hasFreeformBody(operation.requestBodySchema) ? (
        <p className="hint">The body for this action has no named fields. Set it in the JSON tab.</p>
      ) : null}

      {mode === "json" || !valid ? (
        <>
          <label htmlFor="step-input" className="hint">
            {"Use {{trigger.body.field}}, {{steps.key.json.field}}, and {{vars.name}}."}
          </label>
          <textarea
            id="step-input"
            rows={12}
            className={`${fieldClass} font-mono text-xs`}
            spellCheck={false}
            value={template}
            onChange={(event) => onChange(event.target.value)}
          />
          {valid ? null : <p className="notice notice-bad">That input is not valid JSON.</p>}
          <div className="flex flex-wrap gap-1">
            {variables.map((variable) => (
              <span key={variable} className="token cursor-default">
                {variable}
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function isJsonObject(source: string) {
  try {
    const value = JSON.parse(source) as unknown;
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  } catch {
    return false;
  }
}
