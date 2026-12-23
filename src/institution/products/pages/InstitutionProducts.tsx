/**
 * @page InstitutionProducts
 * @route /products
 * @module inst:products
 * @description
 *   Product catalogue with per-institution rate/amount limits and benefits.
 *   Each product expands to show:
 *     1. Institution-level limits (rate, amount overrides)
 *     2. Benefits — perks shown to clients on bids for this product
 *   Above the list: the bank's reference rates (autobid rules price as reference + margin).
 *
 * @owner Ficium Engineering
 */

import { currency } from "@/shared/lib/market";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { portalApi } from "@/shared/lib/portalApi";
import {
  Package, Check,
  Gift, Plus, Shield, Star, Zap, Tag, Percent,
  Users, ToggleRight, ToggleLeft,
} from "lucide-react";
import {
  useProducts,
  useBenefits, useCreateBenefit, useUpdateBenefit,
  useDeactivateBenefit, useBenefitCategories,
} from "@/institution/hooks/useInstitution";
import type { Product, Benefit, BenefitUnit } from "@/institution/types/institution";
import {
  SectionHeader, StatusBadge, EmptyState, InlineAlert,
  FormField, inputCls, Btn, Modal,
} from "@/institution/components/primitives";
import { PageFrame } from "@/shared/components/PageFrame"
import { SectionTabs } from "@/shared/components/SectionTabs";
import { DataList, Sub, optionsFrom } from "@/shared/ui/list/DataList";
import { useUrlTab } from "@/shared/lib/useUrlTab";
import { useModulesAccess } from "@/shared/hooks/useModuleAccess";
import { PRODUCT_PANELS } from "@/app/registry/select";
import { ReferenceRatesPanel } from "../components/ReferenceRatesPanel";

const PANEL_KEYS = PRODUCT_PANELS.map(p => p.moduleKey);

// ─── Helpers ──────────────────────────────────────────────────

function fmtRate(r: number | null | undefined) {
  return r != null ? `${(r * 100).toFixed(2)}%` : "—";
}
function fmtAmt(a: number | null | undefined) {
  return a != null ? `${currency()} ${Number(a).toLocaleString()}` : "—";
}

/** The outer limits Ficium sets for a product. */
interface Caps {
  min_rate?: number | null; max_rate?: number | null; min_amount?: number | null; max_amount?: number | null;
  min_term_months?: number | null; max_term_months?: number | null;
}
interface Limits { minRate: string; maxRate: string; minAmount: string; maxAmount: string; minTerm: string; maxTerm: string; maxShare: string }
type LimitMap = Record<string, Limits>;
const emptyLimit = (): Limits => ({ minRate: "", maxRate: "", minAmount: "", maxAmount: "", minTerm: "", maxTerm: "", maxShare: "" });

/** One row of institution.product_config, as GET /institution/product-limits returns it. */
interface ProductLimitRow {
  product_id: string;
  /** Licensed by Ficium for this bank. Bids are only accepted on licensed products. */
  enabled:    boolean;
  min_rate:   number | string | null;
  max_rate:   number | string | null;
  min_amount: number | string | null;
  max_amount: number | string | null;
  min_term_months: number | null;
  max_term_months: number | null;
  /** Most of a client's income all repayments may take, as a fraction. */
  max_repayment_share?: number | string | null;
}

/** PUT /institution/product-limits answer: applied now, or waiting for a second person. */
interface LimitsSubmitted { pending: boolean; status: "executed" | "pending_approval"; action_id: string }

const LIMITS_QK = ["institution", "product-limits"] as const;

// Rates are stored as fractions (0.085) and edited as percentages (8.5).
const pct = (v: number | string | null) =>
  v === null || v === "" ? "" : String(+(Number(v) * 100).toFixed(4));
const num = (v: number | string | null) => (v === null || v === "" ? "" : String(Number(v)));
const toLimit = (r: ProductLimitRow): Limits => ({
  minRate: pct(r.min_rate), maxRate: pct(r.max_rate),
  minAmount: num(r.min_amount), maxAmount: num(r.max_amount),
  minTerm: num(r.min_term_months), maxTerm: num(r.max_term_months),
  maxShare: pct(r.max_repayment_share ?? null),
});
const fromPct = (v: string) => (v.trim() ? parseFloat(v) / 100 : null);
/** Two decimals of a percent, without binary dust: the server takes four decimals. */
const fromShare = (v: string) => (v.trim() ? Math.round(parseFloat(v) * 100) / 1e4 : null);
const fromNum = (v: string) => (v.trim() ? parseFloat(v) : null);
const fromInt = (v: string) => (v.trim() ? parseInt(v, 10) : null);

const CAT_ICONS: Record<string, React.ElementType> = {
  fee_waiver:       Tag,
  rate_discount:    Percent,
  insurance:        Shield,
  relationship_mgr: Users,
  fast_track:       Zap,
  reward:           Gift,
  bundled_product:  Package,
  other:            Star,
};

// ─── BenefitChip — compact card inside product panel ──────────

function BenefitChip({
  benefit,
  onToggle,
}: {
  benefit: Benefit;
  onToggle: (b: Benefit) => void;
}) {
  const Icon = CAT_ICONS[benefit.cat_code] ?? Star;
  return (
    <div className={`flex items-start gap-2.5 p-3 rounded-xl border bg-white transition-opacity ${
      benefit.is_active ? "border-line" : "border-ink/4 opacity-50"
    }`}>
      <div className="w-7 h-7 rounded-lg bg-ficium/10 flex items-center justify-center shrink-0 mt-0.5">
        <Icon size={13} className="text-ficium" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13px] font-semibold text-ink truncate">{benefit.title}</span>
          {benefit.is_guaranteed && (
            <span className="text-[13px] font-bold px-1 py-0.5 rounded-sm bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              GUARANTEED
            </span>
          )}
        </div>
        {benefit.value_display && (
          <p className="text-[13px] text-muted mt-0.5">{benefit.value_display}</p>
        )}
        {benefit.conditions && (
          <p className="text-[13px] text-muted/70 italic mt-0.5">{benefit.conditions}</p>
        )}
      </div>
      <button
        onClick={() => onToggle(benefit)}
        className="shrink-0 text-muted hover:text-ink transition-colors mt-0.5"
        title={benefit.is_active ? "Deactivate" : "Activate"}
      >
        {benefit.is_active
          ? <ToggleRight size={16} className="text-ficium" />
          : <ToggleLeft size={16} />}
      </button>
    </div>
  );
}

// ─── BenefitForm ──────────────────────────────────────────────
// A benefit is priced: the officer enters a number and its unit, and the
// server writes the wording shown to borrowers (same rules as portal-api
// benefits._UNITS). Qualitative categories carry no value.

const BENEFIT_UNITS: Record<string, { units: BenefitUnit[]; required: boolean }> = {
  rate_discount: { units: ["pct_pa"], required: true },
  fee_waiver:    { units: ["pct", "mur"], required: true },
  reward:        { units: ["mur"], required: true },
  insurance:     { units: ["mur"], required: false },
};
const UNIT_LABEL: Record<BenefitUnit, string> = {
  pct_pa: "% p.a. off the rate", pct: "% of the fee", mur: currency(),
};
const UNIT_MAX: Record<BenefitUnit, number> = { pct_pa: 5, pct: 100, mur: 10_000_000 };

/** Same wording the server writes (benefits._display). */
function benefitPreview(cat: string, amount: number, unit: BenefitUnit): string {
  if (unit === "pct_pa") return `${amount}% p.a. off the rate`;
  if (unit === "pct") return `${amount}% of the fee waived`;
  const mur = `${currency()} ${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  return cat === "fee_waiver" ? `${mur} fee waived`
       : cat === "reward"     ? `${mur} cashback`
       : cat === "insurance"  ? `Cover up to ${mur}`
       : mur;
}

function BenefitForm({
  productId,
  productLabel,
  onSubmit,
  loading,
  error,
  onClose,
}: {
  productId:    string;
  productLabel: string;
  onSubmit:     (data: Partial<Benefit>) => void;
  loading:      boolean;
  error?:       string | null;
  onClose:      () => void;
}) {
  const { data: cats = [] } = useBenefitCategories();
  const [form, setForm] = useState({
    cat_id:        "",
    title:         "",
    description:   "",
    value_amount:  "",
    value_unit:    "" as BenefitUnit | "",
    is_guaranteed: false,
    conditions:    "",
    valid_until:   "",
  });
  const set = (k: string, v: unknown) => setForm(f => ({ ...f, [k]: v }));

  const catCode = cats.find(c => c.id === form.cat_id)?.code ?? "";
  const rule    = BENEFIT_UNITS[catCode];
  const unit    = (form.value_unit || rule?.units[0] || "") as BenefitUnit | "";
  const amount  = Number(form.value_amount);
  const hasAmount = form.value_amount.trim() !== "";
  const amountOk  = !hasAmount || (unit !== "" && amount > 0 && amount <= UNIT_MAX[unit]);
  const valueOk   = !rule || (rule.required ? hasAmount && amountOk : amountOk);
  const titleOk   = form.title.trim().length >= 2 && form.title.trim().length <= 80;

  return (
    <div className="space-y-4">
      {error && <InlineAlert variant="error">{error}</InlineAlert>}
      <div className="text-[13px] text-muted bg-ficium/5 rounded-xl px-3 py-2">
        Shown on every bid for <strong className="text-ink">{productLabel}</strong> while active.
      </div>

      <FormField label="Category" required>
        <select className={inputCls} value={form.cat_id}
                onChange={e => setForm(f => ({ ...f, cat_id: e.target.value, value_amount: "", value_unit: "" }))}>
          <option value="">Select category</option>
          {cats.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </FormField>

      <FormField label="Title" required>
        <input className={inputCls} value={form.title} onChange={e => set("title", e.target.value)}
          placeholder="e.g. Launch rate discount" maxLength={80} />
      </FormField>

      {rule && (
        <FormField label="Value" required={rule.required}
                   hint={hasAmount && amountOk && unit ? `Borrowers see: ${benefitPreview(catCode, amount, unit)}` : undefined}>
          <div className="flex gap-2">
            <input type="number" inputMode="decimal" min={0} step="any" className={`${inputCls} flex-1`}
                   value={form.value_amount} onChange={e => set("value_amount", e.target.value)}
                   placeholder={unit === "pct_pa" ? "0.25" : unit === "pct" ? "50" : "5000"}
                   aria-invalid={!amountOk} />
            {rule.units.length > 1 ? (
              <select className={`${inputCls} w-40`} value={unit} onChange={e => set("value_unit", e.target.value)}>
                {rule.units.map(u => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
              </select>
            ) : (
              <span className="self-center text-[13px] text-muted whitespace-nowrap">{unit && UNIT_LABEL[unit]}</span>
            )}
          </div>
          {!amountOk && unit && (
            <p className="mt-1 text-[13px] text-red-700">Enter more than 0 and at most {UNIT_MAX[unit].toLocaleString()}.</p>
          )}
        </FormField>
      )}

      <FormField label="Conditions" hint="When the benefit applies, in the borrower's words.">
        <input className={inputCls} value={form.conditions} onChange={e => set("conditions", e.target.value)}
          placeholder={`e.g. For loans above ${currency()} 500,000`} />
      </FormField>

      <FormField label="Expires on">
        <input type="date" className={inputCls} value={form.valid_until} onChange={e => set("valid_until", e.target.value)} />
      </FormField>

      <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
          form.is_guaranteed ? "border-emerald-200 bg-emerald-50" : "border-line hover:bg-ink/2"}`}>
        <input type="checkbox" className="mt-0.5" checked={form.is_guaranteed}
               onChange={() => set("is_guaranteed", !form.is_guaranteed)} />
        <span>
          <span className="block text-[13px] font-semibold text-ink">Guaranteed benefit</span>
          <span className="block text-[13px] text-muted">Contractual, shown with a guarantee badge. A checker approves it before it appears on bids.</span>
        </span>
      </label>

      <div className="flex gap-2 pt-1">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" loading={loading}
          disabled={!form.cat_id || !titleOk || !valueOk}
          onClick={() => {
            onSubmit({
              cat_id:        form.cat_id,
              title:         form.title.trim(),
              description:   form.description || undefined,
              is_guaranteed: form.is_guaranteed,
              product_id:    productId,
              value_amount:  rule && hasAmount ? amount : undefined,
              value_unit:    rule && hasAmount && unit ? unit : undefined,
              valid_until:   form.valid_until || undefined,
              conditions:    form.conditions  || undefined,
            });
          }}
        >
          Add benefit
        </Btn>
      </div>
    </div>
  );
}

// ─── ProductBenefits — benefits section inside expanded panel ─

function ProductBenefits({
  product,
  allBenefits,
}: {
  product:     Product;
  allBenefits: Benefit[];
}) {
  const createBenefit     = useCreateBenefit();
  const updateBenefit     = useUpdateBenefit();
  const deactivateBenefit = useDeactivateBenefit();

  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The bank's Setup › Controls switch decides whether a second person
  // approves benefit changes; the server says which happened.
  const say = (r: { pending?: boolean } | undefined, done: string) =>
    setNotice(r?.pending
      ? `Sent for approval. ${done.replace(/\.$/, "")} once a second person approves.`
      : done);

  // Benefits specific to this product OR global (applies to all)
  const productBenefits = allBenefits.filter(b => b.product_id === product.id);
  const globalBenefits  = allBenefits.filter(b => b.product_id === null && b.is_active);

  const handleSubmit = async (data: Partial<Benefit>) => {
    setFormError(null);
    try {
      const r = await createBenefit.mutateAsync(data);
      setShowForm(false);
      say(r, "The benefit appears on new bids.");
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const handleToggle = async (benefit: Benefit) => {
    setNotice(null);
    try {
      if (benefit.is_active) {
        say(await deactivateBenefit.mutateAsync(benefit.id), `"${benefit.title}" is switched off.`);
      } else {
        say(await updateBenefit.mutateAsync({ id: benefit.id, is_active: true }),
            `"${benefit.title}" is switched on.`);
      }
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : "The change was not saved. Try again.");
    }
  };

  return (
    <div className="mt-6 pt-5 border-t border-ink/6">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[13px] font-semibold text-ink">Benefits</p>
          <p className="text-[13px] text-muted">
            Perks shown to clients on your <strong>{product.label}</strong> bids
          </p>
        </div>
        <Btn variant="secondary" size="sm" onClick={() => setShowForm(true)}>
          <Plus size={13} /> Add benefit
        </Btn>
      </div>

      {notice && (
        <div className="mb-3">
          <InlineAlert variant="info" onDismiss={() => setNotice(null)}>{notice}</InlineAlert>
        </div>
      )}

      {/* Product-specific benefits */}
      {productBenefits.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-3">
          {productBenefits.map(b => (
            <BenefitChip key={b.id} benefit={b} onToggle={handleToggle} />
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-muted/60 italic mb-3">
          No benefits added for this product yet.
        </p>
      )}

      {/* Global benefits hint */}
      {globalBenefits.length > 0 && (
        <div className="bg-ink/2 rounded-xl px-4 py-3 border border-ink/4">
          <p className="text-[13px] font-semibold text-muted mb-1.5">
            Also applies — all products
          </p>
          <div className="flex flex-wrap gap-2">
            {globalBenefits.map(b => {
              const Icon = CAT_ICONS[b.cat_code] ?? Star;
              return (
                <div key={b.id} className="flex items-center gap-1.5 text-[13px] text-muted bg-white border border-ink/6 px-2 py-1 rounded-lg">
                  <Icon size={11} className="text-ficium" />
                  {b.title}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={showForm}
        title={`Add benefit — ${product.label}`}
        onClose={() => { setShowForm(false); setFormError(null); }}
      >
        <BenefitForm
          productId={product.id}
          productLabel={product.label}
          onSubmit={handleSubmit}
          loading={createBenefit.isPending}
          error={formError}
          onClose={() => { setShowForm(false); setFormError(null); }}
        />
      </Modal>
    </div>
  );
}

// ─── One product, opened ───────────────────────────────────────────────

function ProductDetail({
  product, licensed, limits, saved, onLimitChange, onSave, allBenefits, panelAccess,
}: {
  product:       Product;
  licensed:      boolean;
  limits:        Limits;
  /** After a save: applied now, or sent for a second person's approval. */
  saved:         "executed" | "pending_approval" | null;
  onLimitChange: (field: string, value: string) => void;
  onSave:        () => Promise<void>;
  allBenefits:   Benefit[];
  /** Module keys of the product panels this user may see (registry: productPanels). */
  panelAccess:   Record<string, boolean>;
}) {
  const [saving,   setSaving]   = useState(false);

  const rc = product.rate_config as Caps | undefined;

  const [saveError, setSaveError] = useState<string | null>(null);
  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await onSave();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save the limits. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[900px]">
          {licensed ? (
            <>
              {/* Limits section */}
              <p className="text-[13px] font-semibold text-ink mb-1">Your product policy</p>
              <p className="text-[13px] text-muted mb-4">
                Every bid on this product, by hand or by autobid, must fall inside these limits. They must sit
                within Ficium&apos;s limits shown in the list. Leave a box empty for no limit. A change needs a second
                person to approve it, unless your bank has switched that off in Setup › Four-eyes controls.
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                {[
                  { field: "minRate",   label: "Min rate (%)",     placeholder: rc?.min_rate   ? `${(rc.min_rate * 100).toFixed(2)}` : "e.g. 7.5"     },
                  { field: "maxRate",   label: "Max rate (%)",     placeholder: rc?.max_rate   ? `${(rc.max_rate * 100).toFixed(2)}` : "e.g. 18.0"    },
                  { field: "minAmount", label: `Min amount (${currency()})`, placeholder: rc?.min_amount ? `${rc.min_amount}` : "e.g. 50000"   },
                  { field: "maxAmount", label: `Max amount (${currency()})`, placeholder: rc?.max_amount ? `${rc.max_amount}` : "e.g. 2000000" },
                  { field: "minTerm",   label: "Min term (months)", placeholder: rc?.min_term_months ? `${rc.min_term_months}` : "e.g. 6" },
                  { field: "maxTerm",   label: "Max term (months)", placeholder: rc?.max_term_months ? `${rc.max_term_months}` : "e.g. 84" },
                ].map(({ field, label, placeholder }) => (
                  <FormField key={field} label={label}>
                    <input
                      type="number"
                      value={limits[field as keyof Limits]}
                      onChange={e => onLimitChange(field, e.target.value)}
                      placeholder={placeholder}
                      className={inputCls}
                    />
                  </FormField>
                ))}
              </div>
              {product.pricing === "instalment_loan" && (
                <div className="mb-4 max-w-md">
                  <FormField label="Repayments, at most % of the client's income"
                    hint="All the client's loans together, this one included. Above it, the pricing screen suggests a lower amount. It never blocks a bid.">
                    <input type="number" min={1} max={100} value={limits.maxShare} placeholder="e.g. 40" className={inputCls}
                      aria-label="Repayments, at most % of the client's income" onChange={e => onLimitChange("maxShare", e.target.value)} />
                  </FormField>
                </div>
              )}
              <Btn variant="primary" size="sm" icon={saved ? Check : undefined} onClick={handleSave} loading={saving}>
                {saved === "executed" ? "Saved" : saved === "pending_approval" ? "Sent for approval" : "Save limits"}
              </Btn>
              {saved === "pending_approval" && (
                <p role="status" className="mt-2 text-[13px] text-muted">
                  A second person must approve the new limits in Approvals. Until then the current limits apply.
                </p>
              )}
              {saveError && <p role="alert" className="mt-2 text-[13px] text-red-700">{saveError}</p>}

              {PRODUCT_PANELS.filter(pp => panelAccess[pp.moduleKey]).map(pp => (
                <div key={pp.key}>{pp.render(product)}</div>
              ))}

              {/* Benefits section */}
              <ProductBenefits product={product} allBenefits={allBenefits} />
            </>
          ) : (
            <p className="text-[13px] text-muted">
              Your bank isn&apos;t licensed for this product yet, so it can&apos;t bid on it.
              Ask your Ficium account manager to enable it.
            </p>
          )}
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────

export default function InstitutionProducts() {
  const { data: products = [],   isLoading } = useProducts();
  const { data: benefits = [],   isLoading: benefitsLoading } = useBenefits();

  const [tab, setTab] = useUrlTab(["products", "rates"] as const);
  const [limits,       setLimits]       = useState<LimitMap>({});
  const [saved,        setSaved]        = useState<Record<string, LimitsSubmitted["status"] | null>>({});
  const panelAccess = useModulesAccess(PANEL_KEYS).allowed;

  const qc = useQueryClient();
  const { data: savedLimits = [] } = useQuery<ProductLimitRow[]>({
    queryKey: LIMITS_QK,
    queryFn:  () => portalApi.get<ProductLimitRow[]>("/institution/product-limits"),
  });
  const stored = (id: string) => {
    const r = savedLimits.find(x => x.product_id === id);
    return r ? toLimit(r) : emptyLimit();
  };
  // Local edits win; otherwise show what's saved.
  const getLimits = (id: string) => limits[id] ?? stored(id);
  const setLimit  = (id: string, field: string, val: string) =>
    setLimits(prev => ({ ...prev, [id]: { ...getLimits(id), [field]: val } }));

  const saveLimits = async (product: Product) => {
    const l = getLimits(product.id);
    const res = await portalApi.put<LimitsSubmitted>(`/institution/product-limits/${product.id}`, {
      min_rate:        fromPct(l.minRate),
      max_rate:        fromPct(l.maxRate),
      min_amount:      fromNum(l.minAmount),
      max_amount:      fromNum(l.maxAmount),
      min_term_months: fromInt(l.minTerm),
      max_term_months: fromInt(l.maxTerm),
      ...(product.pricing === "instalment_loan" ? { max_repayment_share: fromShare(l.maxShare) } : {}),
    });
    await qc.invalidateQueries({ queryKey: LIMITS_QK });
    if (res.status === "executed") {
      setLimits(prev => { const next = { ...prev }; delete next[product.id]; return next; });
      setTimeout(() => setSaved(prev => ({ ...prev, [product.id]: null })), 2500);
    }
    setSaved(prev => ({ ...prev, [product.id]: res.status }));
  };
  const isLicensed = (id: string) => !!savedLimits.find(x => x.product_id === id)?.enabled;

  const caps = (p: Product) => p.rate_config as Caps | undefined;
  const live = (p: Product) => benefits.filter(b => b.product_id === p.id && b.is_active).length;
  const range = (a: string, b: string) => (a === "—" && b === "—" ? "—" : `${a} to ${b}`);

  return (
    <PageFrame>
      <SectionHeader title="Products and pricing"
        subtitle="Ficium licenses the products you can bid on and sets the outer limits. Within them you set your own: limits, benefits and the rates you price from." />
      <SectionTabs idPrefix="products" label="Products and pricing" active={tab} onChange={setTab}
        tabs={[{ key: "products", label: "Products" }, { key: "rates", label: "Reference rates" }]} />
      <div role="tabpanel" id={`products-panel-${tab}`} aria-labelledby={`products-tab-${tab}`} className="mt-5">
        {tab === "rates" ? <ReferenceRatesPanel /> : (
          <DataList id="products" label="Products" items={products} loading={isLoading || benefitsLoading} rowKey={(p) => p.id}
            search={(p) => `${p.label} ${p.code} ${p.family_label ?? ""}`} searchHint="Search products" quiet={(p) => !isLicensed(p.id)}
            filters={[
              { key: "licensed", label: "Licence", options: [{ value: "yes", label: "Licensed" }, { value: "no", label: "Not licensed" }], test: (p, v) => isLicensed(p.id) === (v === "yes") },
              { key: "family", label: "Type", options: optionsFrom(products, (p) => p.family_label ?? "Other"), test: (p, v) => (p.family_label ?? "Other") === v },
            ]}
            columns={[
              { key: "product", label: "Product", sort: (p) => p.label, cell: (p) => <>{p.label}{p.family_label && <Sub>{p.family_label}</Sub>}</> },
              { key: "licence", label: "Licence", sort: (p) => (isLicensed(p.id) ? 0 : 1), cell: (p) => <StatusBadge status={isLicensed(p.id) ? "active" : "inactive"} label={isLicensed(p.id) ? "Licensed" : "Not licensed"} /> },
              { key: "rate", label: "Ficium's rate limits", num: true, sort: (p) => caps(p)?.min_rate, cell: (p) => range(fmtRate(caps(p)?.min_rate), fmtRate(caps(p)?.max_rate)) },
              { key: "amount", label: "Amount limits", num: true, sort: (p) => caps(p)?.max_amount, cell: (p) => range(fmtAmt(caps(p)?.min_amount), fmtAmt(caps(p)?.max_amount)) },
              { key: "benefits", label: "Benefits", num: true, sort: live, cell: (p) => live(p) || "—" },
            ]}
            expand={(p) => (
              <ProductDetail product={p} licensed={isLicensed(p.id)} limits={getLimits(p.id)} saved={saved[p.id] ?? null}
                onLimitChange={(field, val) => setLimit(p.id, field, val)} onSave={() => saveLimits(p)} allBenefits={benefits} panelAccess={panelAccess} />
            )}
            empty={<EmptyState icon={Package} title="No products yet" description="Products appear here once Ficium sets them up." />} />
        )}
      </div>
    </PageFrame>
  );
}
