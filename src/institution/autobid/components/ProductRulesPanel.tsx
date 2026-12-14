/**
 * ProductRulesPanel: on each product's card (Products page), the autobid rules that bid on
 * that product, and a shortcut to add one with the product already ticked. Contributed
 * through the registry (manifest productPanels), so the Products page never names autobid.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Plus } from "lucide-react";
import { Btn, StatusBadge } from "@/institution/components/primitives";
import type { Product } from "@/institution/types/institution";
import { useAutobidOverview, useRules } from "../hooks/useAutobid";
import { RULE_TONE, STATUS_LABELS } from "../lib/labels";
import { RuleBuilder } from "./RuleBuilder";

export function ProductRulesPanel({ product }: { product: Product }) {
  const { data: overview } = useAutobidOverview();
  const licensed = overview?.licensed === true;
  const { data: rules = [], isLoading } = useRules(licensed);
  const [creating, setCreating] = useState(false);
  if (overview && !licensed) return null;   // the bank has no AUTOBID licence
  const vocabulary = overview?.licensed ? overview.data.vocabulary : undefined;
  const mine = rules.filter(r => r.status !== "retired" && r.product_ids?.includes(product.id));
  const appType = Object.entries(vocabulary?.product_ids ?? {}).find(([, id]) => id === product.id)?.[0];

  return (
    <div className="mt-6 pt-5 border-t border-ink/[0.07]">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <p className="text-[13px] font-semibold text-ink flex items-center gap-1.5">
            <Bot className="w-4 h-4 text-ficium" aria-hidden /> Autobid rules
          </p>
          <p className="text-[12px] text-muted">
            Rules that bid on this product automatically. They can only bid inside the limits above.
          </p>
        </div>
        {vocabulary && appType && (
          <Btn size="sm" variant="secondary" icon={Plus} onClick={() => setCreating(true)}>New rule</Btn>
        )}
      </div>
      {isLoading ? (
        <p className="text-[12px] text-muted">Loading rules…</p>
      ) : mine.length === 0 ? (
        <p className="text-[12px] text-muted">No rules bid on this product.</p>
      ) : (
        <ul className="divide-y divide-ink/[0.06] rounded-lg border border-ink/[0.07] bg-white">
          {mine.map(r => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[12.5px]">
              <span className="font-medium text-ink truncate">{r.name}</span>
              <span className="flex items-center gap-3 shrink-0">
                <span className="text-muted">{r.action ? `${r.action.rate_pct}% ${r.action.rate_type}` : "—"}</span>
                <StatusBadge status={RULE_TONE[r.status] ?? "inactive"} label={STATUS_LABELS[r.status]} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/autobid" className="inline-block mt-2 text-[12px] text-ficium hover:underline">
        Approve, pause or edit rules in Autobid →
      </Link>
      {creating && vocabulary && appType && (
        <RuleBuilder vocabulary={vocabulary} initialProducts={[appType]} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}

