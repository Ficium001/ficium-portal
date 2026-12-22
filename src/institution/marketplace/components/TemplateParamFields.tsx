// =============================================================
// Ficium Portal — structured message parameter editor
//
// Institution message templates carry a `params_schema` describing the
// placeholders in their `body_template` (e.g. "Approval typically takes
// {days} business days."). The API renders the message and refuses one with
// an unfilled placeholder. This component renders the right input per
// declared type and reports validity, so the composer can block sending
// until every placeholder is filled.
// =============================================================
import type { ReactNode } from "react";
import { Plus, X } from "lucide-react";

export type ParamSpec = {
  type: "int" | "decimal" | "enum" | "string_list" | "label_amount_list";
  min?: number;
  max?: number;
  values?: string[];
  /** What the client reads for each value. */
  labels?: Record<string, string>;
  max_items?: number;
  max_len?: number;
};

export type ParamValues = Record<string, unknown>;

const humanise = (s: string) =>
  s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** List entries worth sending: trimmed, blanks left out. */
const filled = (v: unknown[]) => v.map((x) => String(x).trim()).filter(Boolean);

/** The message as the client will read it. The API renders the one that is sent, with the same rules. */
export function previewMessage(
  bodyTemplate: string,
  schema: Record<string, ParamSpec> | undefined,
  values: ParamValues,
): string {
  return bodyTemplate.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = values[key];
    if (Array.isArray(v)) return filled(v).join(", ") || "…";
    if (v === undefined || v === null || v === "") return "…";
    return schema?.[key]?.labels?.[String(v)] ?? String(v);
  });
}

/** True when every declared param has a usable value. */
export function paramsComplete(
  schema: Record<string, ParamSpec> | undefined,
  values: ParamValues,
): boolean {
  if (!schema) return true;
  return Object.entries(schema).every(([key, spec]) => {
    const v = values[key];
    if (v === undefined || v === null || v === "") return false;
    if (spec.type === "int" || spec.type === "decimal") {
      const n = Number(v);
      if (Number.isNaN(n)) return false;
      if (spec.min != null && n < spec.min) return false;
      if (spec.max != null && n > spec.max) return false;
      if (spec.type === "int" && !Number.isInteger(n)) return false;
      return true;
    }
    if (Array.isArray(v)) return filled(v).length > 0;
    return String(v).trim().length > 0;
  });
}

function Wrap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] font-bold text-muted uppercase tracking-wider">
        {label}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

const inputCls =
  "w-full text-[13px] rounded-xl border border-ink/12 px-3 py-2 bg-white focus:outline-none focus:border-ficium/50";

/** One line per entry. What is typed is kept as typed, spaces and commas included. */
function ListRows({ label, example, spec, rows, onChange }: {
  label: string;
  example: string;
  spec: ParamSpec;
  rows: string[];
  onChange: (rows: string[]) => void;
}) {
  const max = spec.max_items ?? 12;
  const shown = rows.length > 0 ? rows : [""];
  const replace = (i: number, text: string) => onChange(shown.map((r, j) => (j === i ? text : r)));
  const add = () => { if (shown.length < max) onChange([...shown, ""]); };
  return (
    <fieldset>
      <legend className="text-[10px] font-bold text-muted uppercase tracking-wider">{label}</legend>
      <div className="mt-1 space-y-1.5">
        {shown.map((row, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus={i > 0} // a line just added takes the next key typed
              aria-label={`${label} ${i + 1}`}
              placeholder={i === 0 ? example : undefined}
              maxLength={spec.max_len ?? 80}
              value={row}
              onChange={(e) => replace(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (row.trim()) add();
              }}
              className={inputCls}
            />
            {shown.length > 1 && (
              <button
                type="button"
                aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
                onClick={() => onChange(shown.filter((_, j) => j !== i))}
                className="w-8 h-8 shrink-0 grid place-items-center rounded-lg text-muted hover:text-ink hover:bg-ink/5"
              >
                <X className="w-3.5 h-3.5" aria-hidden />
              </button>
            )}
          </div>
        ))}
      </div>
      {shown.length < max && (
        <button
          type="button"
          onClick={add}
          className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-ficium hover:underline"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden /> Add another
        </button>
      )}
    </fieldset>
  );
}

export default function TemplateParamFields({
  schema,
  values,
  currency,
  onChange,
}: {
  schema: Record<string, ParamSpec> | undefined;
  values: ParamValues;
  /** The request's currency, for the example amounts. */
  currency?: string | null;
  onChange: (next: ParamValues) => void;
}) {
  if (!schema || Object.keys(schema).length === 0) return null;

  const set = (key: string, value: unknown) => onChange({ ...values, [key]: value });

  return (
    <div className="space-y-2.5 bg-cream rounded-xl p-3 border border-ink/[0.07]">
      {Object.entries(schema).map(([key, spec]) => {
        const label = humanise(key);

        if (spec.type === "int" || spec.type === "decimal") {
          return (
            <Wrap key={key} label={label}>
              <input
                type="number"
                inputMode={spec.type === "int" ? "numeric" : "decimal"}
                step={spec.type === "int" ? 1 : "any"}
                min={spec.min}
                max={spec.max}
                value={(values[key] as number | string) ?? ""}
                onChange={(e) =>
                  set(key, e.target.value === "" ? "" : Number(e.target.value))
                }
                className={inputCls}
              />
            </Wrap>
          );
        }

        if (spec.type === "enum") {
          return (
            <Wrap key={key} label={label}>
              <select
                value={(values[key] as string) ?? ""}
                onChange={(e) => set(key, e.target.value)}
                className={inputCls}
              >
                <option value="">Select…</option>
                {(spec.values ?? []).map((v) => (
                  <option key={v} value={v}>{humanise(spec.labels?.[v] ?? v)}</option>
                ))}
              </select>
            </Wrap>
          );
        }

        return (
          <ListRows
            key={key}
            label={label}
            example={
              spec.type === "label_amount_list"
                ? `e.g. Arrangement fee ${currency ? `${currency} ` : ""}5,000`
                : "e.g. Proof of address"
            }
            spec={spec}
            rows={Array.isArray(values[key]) ? (values[key] as string[]) : []}
            onChange={(rows) => set(key, rows)}
          />
        );
      })}
    </div>
  );
}
