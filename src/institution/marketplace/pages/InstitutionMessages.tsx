/**
 * Messages (/messages, /messages/:requestId): every conversation this bank has with a client,
 * the ones waiting for an answer first. On a phone the list and a conversation are two screens.
 */
import { PageFrame } from '@/shared/components/PageFrame'
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, MessageSquare } from "lucide-react";
import { useState } from "react";
import { Btn, FilterPills, inputCls, EmptyState, InlineAlert, SectionHeader, SkeletonCard } from "@/institution/components/primitives";
import RequestChat from "@/shared/components/RequestChat";
import { formatAmount, formatDistanceToNow } from "@/shared/lib/format";
import { useChatThreads, type ChatThreadSummary } from "../hooks/useRequestChat";

const who = (t?: ChatThreadSummary) =>
  t?.client_name ?? (t?.client_ref ? `Client ${t.client_ref.slice(0, 8)}` : "Client");
const about = (t: ChatThreadSummary) => `${t.product_label}, ${formatAmount(Number(t.amount), t.currency)}`;

/** How long the client has waited, without "ago": "3h", "2d". */
const waited = (since: string) => formatDistanceToNow(since).replace(" ago", "");

function ThreadStatus({ t }: { t: ChatThreadSummary }) {
  if (t.waiting_since) {
    const w = waited(t.waiting_since);
    return (
      <span className="text-[13px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        {w === "just now" ? "New" : `Waiting ${w}`}
      </span>
    );
  }
  if (!t.is_open) return <span className="text-[13px] text-muted whitespace-nowrap">Closed</span>;
  return <span className="text-[13px] text-muted whitespace-nowrap">{formatDistanceToNow(t.last_message_at)}</span>;
}

function ThreadRow({ t, current }: { t: ChatThreadSummary; current: boolean }) {
  return (
    <li className="border-b border-ink/6 last:border-0">
      <Link
        to={`/messages/${t.request_id}`}
        aria-current={current ? "page" : undefined}
        className={`flex items-center gap-3 px-4 py-3.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ficium ${
          current ? "bg-ficium/6" : "hover:bg-cream/60"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-3">
            <span className="text-[14px] font-semibold text-ink truncate">{who(t)}</span>
            <ThreadStatus t={t} />
          </span>
          <span className="block text-[13px] text-muted truncate">{about(t)}</span>
          <span className={`block text-[13px] truncate mt-0.5 ${t.waiting_since ? "text-ink font-medium" : "text-muted"}`}>
            {t.last_side === "institution" && "Your bank: "}{t.last_body}
          </span>
        </span>
        <ChevronRight className="w-4 h-4 text-muted shrink-0 lg:hidden" aria-hidden />
      </Link>
    </li>
  );
}

export default function InstitutionMessages() {
  const { requestId } = useParams();
  const { data: threads, isLoading, isError, error, refetch } = useChatThreads();
  const waiting = threads?.filter((t) => t.waiting_since).length ?? 0;
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "waiting" | "closed">("all");
  const shown = (threads ?? []).filter((t) => (show === "all" || (show === "waiting" ? !!t.waiting_since : !t.is_open))
    && `${who(t)} ${about(t)} ${t.last_body}`.toLowerCase().includes(q.trim().toLowerCase()));
  const open = threads?.find((t) => t.request_id === requestId);

  return (
    <PageFrame>
      <div className={requestId ? "hidden lg:block" : undefined}>
        <SectionHeader
          title="Messages"
          subtitle={waiting > 0 ? `${waiting} ${waiting === 1 ? "client is" : "clients are"} waiting for an answer.` : "Nobody is waiting for an answer."}
        />
      </div>

      {isError && (
        <div className="mb-4 space-y-3">
          <InlineAlert variant="error">{error.message}</InlineAlert>
          <Btn variant="secondary" size="sm" onClick={() => refetch()}>Try again</Btn>
        </div>
      )}
      {isLoading && !requestId && <SkeletonCard />}
      {threads?.length === 0 && !requestId && (
        <EmptyState icon={MessageSquare} title="No messages yet"
          description="When you have a live offer, the client's questions show here." />
      )}

      <div className="lg:grid lg:grid-cols-[360px_1fr] lg:gap-5 lg:items-start">
        {threads && threads.length > 0 && (
          <div className={requestId ? "hidden lg:block" : undefined}>
            <div className="space-y-2 mb-3">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, product or words" aria-label="Search conversations" className={inputCls} />
              <FilterPills options={[{ key: "all", label: "All" }, { key: "waiting", label: waiting ? `Waiting ${waiting}` : "Waiting" }, { key: "closed", label: "Closed" }]} value={show} onChange={setShow} />
            </div>
            {shown.length === 0 && <p className="border-y border-line py-8 text-center text-[13.5px] text-muted">No conversation matches.</p>}
          <ul aria-label="Conversations"
              className="bg-white border-t border-line lg:max-h-[calc(100dvh-300px)] lg:overflow-y-auto">
            {shown.map((t) => <ThreadRow key={t.request_id} t={t} current={t.request_id === requestId} />)}
          </ul>
          </div>
        )}
        {requestId ? (
          <section aria-label={`Conversation with ${who(open)}`}
                   className="lg:col-start-2 bg-white rounded-xl border border-line h-[calc(100dvh-170px)] lg:h-[calc(100dvh-272px)] min-h-[380px] flex flex-col overflow-hidden">
            <header className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-line">
              <Link to="/messages" aria-label="All messages" className="lg:hidden text-muted hover:text-ink">
                <ArrowLeft className="w-5 h-5" aria-hidden />
              </Link>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-ink truncate">{who(open)}</h2>
                {open && <p className="text-[13px] text-muted truncate">{about(open)}</p>}
              </div>
            </header>
            <RequestChat requestId={requestId} />
          </section>
        ) : threads && threads.length > 0 && (
          <p className="hidden lg:block text-[13px] text-muted text-center py-24">Choose a conversation.</p>
        )}
      </div>
    </PageFrame>
  );
}
