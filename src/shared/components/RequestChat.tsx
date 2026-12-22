/**
 * @component RequestChat
 * @description The bank's conversation with one client about one request. Fills its parent, which
 * must be a flex column with a limited height: messages scroll, the composer stays in view.
 *
 * Both sides choose from set messages until the client accepts the bank's offer, then write
 * freely. The API decides who may write and when; this component shows what it answers.
 */
import { locale } from "@/shared/lib/market";
import { useState } from "react";
import { Lock, MessageSquare, Send } from "lucide-react";

import { Btn, InlineAlert } from "@/institution/components/primitives";
import { PortalApiError } from "@/shared/lib/portalApi";
import TemplateParamFields, {
  paramsComplete,
  previewMessage,
  type ParamSpec,
  type ParamValues,
} from "@/institution/marketplace/components/TemplateParamFields";
import {
  useMessageTemplates,
  useRequestChat,
  useSendMessage,
  type ChatMessage,
  type ClosedReason,
} from "@/institution/marketplace/hooks/useRequestChat";

const MAX_BODY_LEN = 2000;

const CLOSED: Record<ClosedReason, string> = {
  no_offer:       "You can message this client once your offer is live.",
  offer_ended:    "Your offer is no longer live, so this conversation is closed.",
  other_accepted: "The client accepted another bank's offer, so this conversation is closed.",
};

const fieldCls =
  "w-full text-[13px] rounded-xl border border-ink/12 px-3.5 py-2.5 bg-white focus:outline-none focus:border-ficium/50";

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString(locale(), {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

function SendError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-[12.5px] text-red-600">
      {error instanceof PortalApiError ? error.message : "Not sent. Check your connection and try again."}
    </p>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.sender_type === "institution";
  return (
    <li className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
        mine ? "bg-ficium text-white" : "bg-cream border border-ink/[0.07] text-ink"
      }`}>
        <div className={`text-[11px] font-semibold mb-0.5 ${mine ? "text-white/80" : "text-muted"}`}>
          {message.sender_label}
        </div>
        <div className="text-[13px] whitespace-pre-wrap break-words">{message.body}</div>
        <div className={`text-[11px] mt-1 ${mine ? "text-white/80" : "text-muted"}`}>
          {fmtTime(message.created_at)}
        </div>
      </div>
    </li>
  );
}

function NoWriting({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-[12.5px] text-muted">
      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden /> {text}
    </p>
  );
}

function FreeComposer({ requestId }: { requestId: string }) {
  const send = useSendMessage(requestId);
  const [text, setText] = useState("");
  const body = text.trim();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (body && !send.isPending) send.mutate({ kind: "free", body }, { onSuccess: () => setText("") });
      }}
    >
      <textarea
        aria-label="Message to the client"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_BODY_LEN}
        placeholder="Write to the client…"
        rows={2}
        className={`${fieldCls} resize-none`}
      />
      <SendError error={send.error} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-muted tabular-nums">
          {text.length > MAX_BODY_LEN * 0.9 && `${text.length}/${MAX_BODY_LEN}`}
        </span>
        <Btn type="submit" disabled={!body} loading={send.isPending} icon={Send}>Send</Btn>
      </div>
    </form>
  );
}

function SetMessageComposer({ requestId, knowsClient, currency }: {
  requestId: string;
  knowsClient: boolean;
  currency: string | null;
}) {
  const send = useSendMessage(requestId);
  const { data: templates, isError } = useMessageTemplates(requestId, true);
  const [code, setCode] = useState("");
  const [params, setParams] = useState<ParamValues>({});

  const template = templates?.find((t) => t.code === code);
  const schema = template?.params_schema as Record<string, ParamSpec> | undefined;
  const ready = Boolean(template) && paramsComplete(schema, params);
  const choose = (next: string) => { setCode(next); setParams({}); send.reset(); };

  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !send.isPending) {
          send.mutate({ kind: "structured", template_code: code, params }, { onSuccess: () => choose("") });
        }
      }}
    >
      <select aria-label="Message" value={code} onChange={(e) => choose(e.target.value)} className={fieldCls}>
        <option value="">Choose a message…</option>
        {(templates ?? []).map((t) => (
          <option key={t.code} value={t.code}>{t.label}</option>
        ))}
      </select>

      <TemplateParamFields schema={schema} values={params} currency={currency} onChange={setParams} />

      {template && (
        <div className="border border-ink/[0.07] rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-muted mb-0.5">The client will read</div>
          <p className="text-[13px] text-ink break-words">{previewMessage(template.body_template, schema, params)}</p>
        </div>
      )}

      {isError && <p role="alert" className="text-[12.5px] text-red-600">The messages could not be loaded. Reload the page to try again.</p>}
      <SendError error={send.error} />
      <div className="flex items-end justify-between gap-4">
        <p className="text-[11px] text-muted">
          Both sides choose from set messages until the client accepts your offer.
          {!knowsClient && " You don't see who the client is until then."}
        </p>
        <Btn type="submit" disabled={!ready} loading={send.isPending} icon={Send}>Send</Btn>
      </div>
    </form>
  );
}

export default function RequestChat({ requestId }: { requestId: string }) {
  const { data: thread, isLoading, error } = useRequestChat(requestId);

  if (isLoading) return <p className="p-6 text-center text-[13px] text-muted">Loading conversation…</p>;
  if (!thread) {
    return <div className="p-4"><InlineAlert variant="error">{error?.message ?? "The conversation could not be loaded."}</InlineAlert></div>;
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Reversed, so the newest message stays in view when one arrives or the form below grows.
          Gives up its height before the form does. */}
      <div className="flex-[1_999_auto] min-h-[120px] overflow-y-auto flex flex-col-reverse">
        {thread.messages.length === 0 ? (
          <div className="m-auto py-8 text-center">
            <MessageSquare className="w-5 h-5 text-muted/50 mx-auto mb-2" aria-hidden />
            <p className="text-[13px] text-muted">No messages yet.</p>
          </div>
        ) : (
          <ul aria-label="Messages" className="mb-auto space-y-2.5 px-4 sm:px-5 py-4">
            {thread.messages.map((m) => <Bubble key={m.id} message={m} />)}
          </ul>
        )}
      </div>
      <div className="min-h-0 overflow-y-auto border-t border-ink/[0.07] px-4 sm:px-5 py-3.5">
        {thread.closed_reason ? <NoWriting text={CLOSED[thread.closed_reason]} />
          : !thread.can_send ? <NoWriting text="Your role can read client messages but not send them." />
          // Keyed: a message written for one client must never be left in the box for the next.
          : thread.can_send_free_text ? <FreeComposer key={requestId} requestId={requestId} />
          : <SetMessageComposer key={requestId} requestId={requestId} knowsClient={thread.knows_client} currency={thread.currency} />}
      </div>
    </div>
  );
}
