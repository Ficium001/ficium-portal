/** A key or secret Ficium shows once and cannot show again. Stays until the person says it is stored. */
import { useState, type ReactNode } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { Btn } from "@/institution/components/primitives";

export function SecretOnce({ title, value, onStored, children }: {
  title: string; value: string; onStored: () => void; children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch { /* the browser said no: it is on screen, to select by hand */ }
  };
  return (
    <section aria-label={title} className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
      <h3 className="flex items-center gap-2 text-[13px] font-bold text-amber-800">
        <KeyRound className="w-4 h-4 shrink-0" aria-hidden />
        {title}
      </h3>
      <code className="block select-all bg-white border border-amber-200 rounded-lg px-3 py-2.5 text-[13px] font-mono text-ink break-all">
        {value}
      </code>
      <div className="text-[13px] text-amber-800">{children}</div>
      <div className="flex flex-wrap gap-2">
        <Btn size="sm" icon={copied ? Check : Copy} onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Btn>
        <Btn size="sm" variant="secondary" onClick={onStored}>I've stored it</Btn>
      </div>
    </section>
  );
}
