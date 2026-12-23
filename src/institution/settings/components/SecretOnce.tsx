/** A key or secret Ficium shows once and cannot show again. It stays until the person says it is
 *  saved, and nobody leaves the page by accident before that. */
import { useEffect, useState, type ReactNode } from "react";
import { useBlocker } from "react-router-dom";
import { Check, Copy, KeyRound } from "lucide-react";
import { Btn, ConfirmModal } from "@/institution/components/primitives";

export function SecretOnce({ title, value, onStored, children }: {
  title: string; value: string; onStored: () => void; children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const leaving = useBlocker(({ currentLocation, nextLocation }) =>
    currentLocation.pathname + currentLocation.search !== nextLocation.pathname + nextLocation.search);

  // Closing the tab or reloading: the browser asks in its own words.
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, []);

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
      <label className="flex items-start gap-2.5 text-[13px] font-semibold text-amber-900 cursor-pointer">
        <input type="checkbox" className="mt-0.5 accent-ficium" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I have saved it somewhere safe. Ficium cannot show it again.
      </label>
      <div className="flex flex-wrap gap-2">
        <Btn size="sm" icon={copied ? Check : Copy} onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Btn>
        <Btn size="sm" variant="secondary" disabled={!saved} onClick={onStored}>Done</Btn>
      </div>
      <ConfirmModal
        open={leaving.state === "blocked"} onClose={() => leaving.reset?.()} onConfirm={() => leaving.proceed?.()}
        title="Have you saved it?" confirmLabel="Leave the page"
        description="Ficium cannot show it again. Without it you have to create a new one and have it approved."
      />
    </section>
  );
}
