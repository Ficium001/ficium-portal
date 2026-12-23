/**
 * API calls (Setup › Integrations): every call the bank's systems made, newest first.
 *
 * A developer pastes the request id from an error and sees the call; an administrator sees which
 * key made it and why it was refused. Kept 90 days, without bodies or query values.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ListTree } from "lucide-react";
import { useApiCalls, useApiKeys } from "@/institution/hooks/useInstitution";
import type { ApiCall } from "@/institution/types/institution";
import { locale } from "@/shared/lib/market";
import { Btn, EmptyState, InlineAlert, SkeletonCard, inputCls } from "@/institution/components/primitives";

const when = (iso: string) => new Date(iso).toLocaleString(locale(), {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

const tone = (status: number) =>
  status >= 500 ? "text-red-600" : status >= 400 ? "text-amber-700" : "text-emerald-700";

function CallRow({ call }: { call: ApiCall }) {
  return (
    <li className="px-5 py-3 border-b border-ink/5 last:border-0 text-[13px] space-y-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2.5">
        <span className={`font-bold tabular-nums ${tone(call.status)}`}>{call.status}</span>
        <code className="font-mono text-ink break-all">{call.method} {call.path}</code>
        {call.error && <code className="font-mono text-amber-700">{call.error}</code>}
      </p>
      {call.message && <p className="text-ink">{call.message}</p>}
      <p className="text-muted">
        <time dateTime={call.at}>{when(call.at)}</time> · {call.duration_ms} ms · {call.key_label} ({call.key_prefix}…)
        {call.client_ip && <> · from {call.client_ip}</>}
      </p>
      <p className="text-muted">Request id <code className="font-mono select-all break-all">{call.request_id}</code></p>
    </li>
  );
}

export function ApiCallsTab({ isAdmin }: { isAdmin: boolean }) {
  const [params, setParams] = useSearchParams();
  const keyId = params.get("key") ?? "";
  const [failed, setFailed] = useState(false);
  const [until, setUntil] = useState("");          // the browser's own time, as typed
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const { data: keys = [] } = useApiKeys(isAdmin);
  const calls = useApiCalls({ keyId, failed, q, until: until ? new Date(until).toISOString() : "" }, isAdmin);
  const rows = calls.data?.pages.flatMap((p) => p.calls) ?? [];
  const filtered = keyId !== "" || failed || q !== "" || until !== "";

  if (!isAdmin) {
    return <EmptyState icon={ListTree} title="For administrators"
                       description="Only your bank's administrators can see API calls." />;
  }
  const pickKey = (id: string) => setParams((p) => {
    if (id) p.set("key", id); else p.delete("key");
    return p;
  }, { replace: true });
  const clear = () => { pickKey(""); setFailed(false); setUntil(""); setTyped(""); setQ(""); };

  return (
    <div className="space-y-4">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.3fr_1fr_1.3fr] items-end"
            onSubmit={(e) => { e.preventDefault(); setQ(typed.trim()); }}>
        <label className="text-[13px] text-muted">Request id, or start of the address
          <input type="search" value={typed} placeholder="6f1f0f7e… or /v1/bids" className={inputCls}
                 onChange={(e) => { setTyped(e.target.value); if (!e.target.value) setQ(""); }}
                 onBlur={() => setQ(typed.trim())} />
        </label>
        <label className="text-[13px] text-muted">Key
          <select value={keyId} onChange={(e) => pickKey(e.target.value)} className={inputCls}>
            <option value="">All keys</option>
            {keys.map((k) => <option key={k.id} value={k.id}>{k.label} ({k.key_prefix}…)</option>)}
          </select>
        </label>
        <label className="text-[13px] text-muted">Show
          <select value={failed ? "failed" : "all"} onChange={(e) => setFailed(e.target.value === "failed")} className={inputCls}>
            <option value="all">All calls</option>
            <option value="failed">Only failed</option>
          </select>
        </label>
        <label className="text-[13px] text-muted">Up to
          <input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} className={inputCls} />
        </label>
      </form>

      {calls.error && <InlineAlert variant="error">{calls.error.message}</InlineAlert>}
      {calls.isLoading ? <SkeletonCard />
        : rows.length === 0 && !calls.error
          ? <EmptyState icon={ListTree} title={filtered ? "No call matches" : "No calls yet"}
                        description={filtered ? "Calls appear here a few seconds after they are made."
                          : "Every call your systems make with an API key appears here for 90 days."}
                        action={filtered ? <Btn size="sm" variant="secondary" onClick={clear}>Clear the filters</Btn> : undefined} />
          : <ul className="bg-white rounded-xl border border-line overflow-hidden" aria-label="API calls">
              {rows.map((c) => <CallRow key={c.id} call={c} />)}
            </ul>}
      {calls.hasNextPage && (
        <Btn size="sm" variant="secondary" loading={calls.isFetchingNextPage} onClick={() => void calls.fetchNextPage()}>
          Show older calls
        </Btn>
      )}
    </div>
  );
}
