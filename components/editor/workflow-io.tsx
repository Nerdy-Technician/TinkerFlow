import { inputTypes, type InputType, type WorkflowInput, type WorkflowOutput } from "@/lib/workflows/io";

export type CallableWorkflow = { id: string; name: string; triggerType: string; inputs?: WorkflowInput[]; outputs?: WorkflowOutput[] };

const blankInput: WorkflowInput = { name: "", label: "", type: "text", required: false, default: "" };

// The inputs a workflow takes when another workflow or the API calls it.
export function InputsEditor({ inputs, onChange, disabled }: { inputs: WorkflowInput[]; onChange: (inputs: WorkflowInput[]) => void; disabled?: boolean }) {
  const update = (index: number, patch: Partial<WorkflowInput>) => onChange(inputs.map((input, other) => (other === index ? { ...input, ...patch } : input)));
  return (
    <div className="grid gap-2">
      <span className="label">Inputs</span>
      {inputs.length === 0 ? <p className="hint">None. Callers can send anything, read as {"{{trigger.body}}"}.</p> : null}
      {inputs.map((input, index) => (
        <div key={index} className="grid gap-1.5 rounded-md border border-line p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] gap-1.5">
            <input aria-label="Input name" placeholder="name" className="field font-mono" value={input.name} disabled={disabled} onChange={(event) => update(index, { name: event.target.value.replace(/[^A-Za-z0-9_]/g, "") })} />
            <select aria-label="Input type" className="field" value={input.type} disabled={disabled} onChange={(event) => update(index, { type: event.target.value as InputType })}>
              {inputTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => onChange(inputs.filter((_, other) => other !== index))} aria-label={`Remove ${input.name || "input"}`}>
              Remove
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <input aria-label="Label" placeholder="Label (optional)" className="field" value={input.label} disabled={disabled} onChange={(event) => update(index, { label: event.target.value })} />
            <input aria-label="Default" placeholder="Default" className="field font-mono" value={input.default} disabled={disabled} onChange={(event) => update(index, { default: event.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={input.required} disabled={disabled} onChange={(event) => update(index, { required: event.target.checked })} />
            Required
          </label>
        </div>
      ))}
      <button type="button" className="btn btn-sm w-fit" disabled={disabled} onClick={() => onChange([...inputs, blankInput])}>
        Add input
      </button>
    </div>
  );
}

// What the workflow hands back to a caller. Without outputs, callers get every step's result.
export function OutputsEditor({ outputs, onChange, disabled }: { outputs: WorkflowOutput[]; onChange: (outputs: WorkflowOutput[]) => void; disabled?: boolean }) {
  const update = (index: number, patch: Partial<WorkflowOutput>) => onChange(outputs.map((output, other) => (other === index ? { ...output, ...patch } : output)));
  return (
    <div className="grid gap-2">
      <span className="label">Outputs</span>
      {outputs.length === 0 ? <p className="hint">None. A caller gets every step&apos;s result, keyed by step.</p> : null}
      {outputs.map((output, index) => (
        <div key={index} className="grid grid-cols-[8rem_minmax(0,1fr)_auto] gap-1.5">
          <input aria-label="Output name" placeholder="name" className="field font-mono" value={output.name} disabled={disabled} onChange={(event) => update(index, { name: event.target.value.replace(/[^A-Za-z0-9_]/g, "") })} />
          <input aria-label="Output value" placeholder="{{steps.lookup.json.id}}" className="field font-mono" value={output.value} disabled={disabled} onChange={(event) => update(index, { value: event.target.value })} />
          <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => onChange(outputs.filter((_, other) => other !== index))} aria-label={`Remove ${output.name || "output"}`}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-sm w-fit" disabled={disabled} onClick={() => onChange([...outputs, { name: "", value: "" }])}>
        Add output
      </button>
    </div>
  );
}

// A Sub-workflow step's settings as a form: pick the workflow, then fill its declared inputs.
export function WorkflowCallFields({ config, workflows, onChange, disabled }: { config: string; workflows: CallableWorkflow[]; onChange: (config: string) => void; disabled?: boolean }) {
  let parsed: { workflowId?: string; input?: Record<string, unknown> } = {};
  try {
    parsed = JSON.parse(config || "{}");
  } catch {
    return <p className="notice notice-warn">These settings aren&apos;t valid JSON. Fix them in the JSON view below.</p>;
  }
  const input = parsed.input && typeof parsed.input === "object" ? parsed.input : {};
  const chosen = workflows.find((workflow) => workflow.id === parsed.workflowId);
  const write = (next: { workflowId?: string; input?: Record<string, unknown> }) => onChange(JSON.stringify({ ...parsed, ...next }, null, 2));
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <label htmlFor="call-workflow" className="label">
          Workflow
        </label>
        <select
          id="call-workflow"
          className="field"
          value={parsed.workflowId ?? ""}
          disabled={disabled}
          onChange={(event) => {
            const next = workflows.find((workflow) => workflow.id === event.target.value);
            write({ workflowId: event.target.value, input: Object.fromEntries((next?.inputs ?? []).map((field) => [field.name, input[field.name] ?? ""])) });
          }}
        >
          <option value="">Choose a workflow</option>
          {workflows.map((workflow) => (
            <option key={workflow.id} value={workflow.id}>
              {workflow.name}
            </option>
          ))}
        </select>
      </div>
      {chosen && (chosen.inputs ?? []).length > 0 ? (
        <div className="grid gap-2">
          {(chosen.inputs ?? []).map((field) => (
            <div key={field.name} className="grid gap-1">
              <label htmlFor={`call-input-${field.name}`} className="label">
                {field.label || field.name}
                <span className="ml-1.5 font-mono text-[10.5px] font-normal text-muted">
                  {field.type}
                  {field.required ? ", required" : ""}
                </span>
              </label>
              <input
                id={`call-input-${field.name}`}
                className="field font-mono"
                placeholder={field.default || "{{steps.previous.json.value}}"}
                value={typeof input[field.name] === "string" ? (input[field.name] as string) : input[field.name] === undefined ? "" : JSON.stringify(input[field.name])}
                disabled={disabled}
                onChange={(event) => write({ input: { ...input, [field.name]: event.target.value } })}
              />
            </div>
          ))}
        </div>
      ) : chosen ? (
        <p className="hint">This workflow declares no inputs. Anything under &quot;input&quot; in the JSON below reaches it as {"{{trigger.body}}"}.</p>
      ) : null}
      {chosen && (chosen.outputs ?? []).length > 0 ? (
        <p className="hint">
          Returns {(chosen.outputs ?? []).map((output) => output.name).join(", ")}, read as {"{{steps.<this step>.json.<name>}}"}.
        </p>
      ) : null}
    </div>
  );
}
