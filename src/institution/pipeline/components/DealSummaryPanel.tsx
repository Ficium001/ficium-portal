import { currency as homeCurrency, locale } from '@/shared/lib/market'
const fmtMoney = (v: number, currency?: string | null) =>
  `${currency ?? homeCurrency()} ${Number(v).toLocaleString(locale(), { maximumFractionDigits: 0 })}`;

interface DealSummaryPanelProps {
  amount:     number;
  currency?:  string | null;
  rate:       number;
  termMonths: number;
}

export function DealSummaryPanel({ amount, currency, rate, termMonths }: DealSummaryPanelProps) {
  const items = [
    { label: "Deal amount", value: fmtMoney(amount, currency) },
    { label: "Rate",        value: `${(rate * 100).toFixed(2)}%` },
    { label: "Term",        value: `${termMonths}m` },
  ];

  return (
    <div className="bg-white border border-line rounded-2xl p-4 grid grid-cols-3 gap-3">
      {items.map(({ label, value }) => (
        <div key={label}>
          <div className="text-[13px] text-muted font-bold">{label}</div>
          <div className="font-display font-bold text-[14px] text-ink mt-0.5">{value}</div>
        </div>
      ))}
    </div>
  );
}
