/**
 * Signing a document (/sign/:token) — public: the person opens it from the link in their email.
 *
 * One step at a time, the same order the server enforces: read the document, prove it is you with
 * the code sent by email, then sign, or decline with a reason. Every action lands in the envelope's
 * hash-chained audit trail. Opening the page is itself recorded, so it is never refreshed on a timer.
 *
 * Data: signerApi → portal-api /esign/public/:token/*
 */
import { useCallback, useEffect, useRef, useState, type ElementType, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, Check, CircleCheck, CircleX, Clock, FileText, LockKeyhole } from 'lucide-react'
import FiciumLogo from '@/shared/ui/FiciumLogo'
import { locale } from '@/shared/lib/market'
import { signerApi, SignerApiError, type CeremonyState } from '../api/signerApi'

/** The document link works for 10 minutes; fetch a new one a little before that. */
const LINK_FRESH_MS = 8 * 60_000
const RESEND_WAIT_S = 30
const button = 'inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg text-white text-[15px] font-semibold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium'
const primary = `${button} bg-ficium hover:bg-ficium-deep`
const quiet = 'text-[14px] font-semibold text-ficium hover:underline disabled:text-muted disabled:no-underline rounded-sm focus-visible:outline-2 focus-visible:outline-ficium'
const field = 'w-full bg-white border border-ink/20 rounded-lg px-3.5 text-ink outline-hidden focus:border-ficium focus:ring-2 focus:ring-ficium/20'

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-white text-ink font-body flex flex-col">
      <header className="h-14 border-b border-line flex items-center gap-2.5 px-4 sm:px-6">
        <FiciumLogo heightPx={22} className="-ml-2 -mr-1.5" /><span className="text-[14.5px] font-semibold">Ficium</span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[13.5px] text-muted"><LockKeyhole className="w-3.5 h-3.5" aria-hidden />Secure signing</span>
      </header>
      <main className="flex-1 w-full max-w-[560px] mx-auto px-4 sm:px-6 py-8 sm:py-14">{children}</main>
      <footer className="w-full max-w-[560px] mx-auto px-4 sm:px-6 pb-8 text-[13px] text-muted">
        Each action here is recorded. The finished document is sealed, so any later change to it can be detected.
      </footer>
    </div>
  )
}

function Ending({ icon: Icon, tone, title, children }: { icon: ElementType; tone: string; title: string; children: ReactNode }) {
  return (
    <Frame>
      <Icon className={`w-10 h-10 ${tone}`} aria-hidden />
      <h1 className="font-display text-[28px] font-bold mt-4">{title}</h1>
      <p className="text-[15.5px] text-muted mt-3 leading-relaxed">{children}</p>
    </Frame>
  )
}

function Step({ n, title, state, note, children }: { n: number; title: string; state: 'done' | 'now' | 'later'; note?: ReactNode; children: ReactNode }) {
  return (
    <li className="py-5 border-b border-line" aria-current={state === 'now' ? 'step' : undefined}>
      <div className="flex items-center gap-3.5">
        <span className={`w-7 h-7 rounded-full grid place-items-center text-[14px] font-semibold shrink-0 ${state === 'done' ? 'bg-emerald-700 text-white' : state === 'now' ? 'bg-ficium text-white' : 'bg-ink/8 text-muted'}`}>
          {state === 'done' ? <Check className="w-4 h-4" aria-label="Done" /> : n}
        </span>
        <h2 className={`text-[16px] font-semibold ${state === 'later' ? 'text-muted' : ''}`}>{title}</h2>
        {state === 'done' && note && <span className="ml-auto">{note}</span>}
      </div>
      {state === 'now' && <div className="mt-3 sm:pl-[42px]">{children}</div>}
    </li>
  )
}

/** The server's reasons, in words a client understands. */
function plain(e: unknown): string {
  if (!(e instanceof SignerApiError)) return 'Something went wrong. Check your connection and try again.'
  if (e.status === 401) return 'That code is wrong or has expired. Use the code in the newest email, or ask for a new one.'
  if (/prior signature/i.test(e.message)) return 'Someone else has to sign before you. Try again later from the same link.'
  return e.message
}

export default function SignCeremony() {
  const { token = '' } = useParams<{ token: string }>()
  const [doc, setDoc] = useState<CeremonyState | null>(null)
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null)
  const loadedAt = useRef(0)
  const [read, setRead] = useState(false)
  const [wait, setWait] = useState<number | null>(null)   // seconds until another code may be asked for; null = none sent
  const [code, setCode] = useState('')
  const [agree, setAgree] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<'signed' | 'complete' | 'declined' | null>(null)

  const fail = (e: unknown) => setLoadError(e instanceof SignerApiError ? { status: e.status, message: e.message } : { status: 0, message: '' })
  const load = useCallback(async () => {
    const s = await signerApi.state(token)
    loadedAt.current = Date.now()
    setDoc(s); setLoadError(null)
    return s
  }, [token])
  useEffect(() => { load().catch(fail) }, [load])
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setError(null)
    try { await fn() } catch (e) {
      // Closed while the page was open: say so, instead of an error beside a button that can't work.
      if (e instanceof SignerApiError && e.status === 410) fail(e); else setError(plain(e))
    } finally { setBusy(null) }
  }
  const openDocument = () => {
    // The tab opens at once, or the browser blocks it; the address follows if a new link is needed.
    const tab = window.open('', '_blank')
    if (!tab) { setError('Your browser blocked the document. Allow pop-ups for this page and try again.'); return }
    tab.opener = null
    void run('open', async () => {
      try {
        const s = doc && Date.now() - loadedAt.current < LINK_FRESH_MS ? doc : await load()
        tab.location.href = s.document_url
        setRead(true)
      } catch (e) { tab.close(); throw e }
    })
  }
  const sendCode = () => run('code', async () => { await signerApi.requestOtp(token); setCode(''); setWait(RESEND_WAIT_S) })
  const verify = (e: FormEvent) => { e.preventDefault(); void run('verify', async () => { await signerApi.verifyOtp(token, code); setDoc((d) => d && { ...d, otp_verified: true }) }) }
  const sign = () => run('sign', async () => { const r = await signerApi.sign(token); setOutcome(r.envelope_status === 'completed' ? 'complete' : 'signed') })
  const decline = () => run('decline', async () => { await signerApi.decline(token, reason.trim()); setOutcome('declined') })

  if (outcome === 'complete') return <Ending icon={CircleCheck} tone="text-emerald-700" title="Signed by everyone">Your signature is recorded and the document is sealed. You can close this page.</Ending>
  if (outcome === 'signed') return <Ending icon={CircleCheck} tone="text-emerald-700" title="You’ve signed">Your signature is recorded. The document is sealed once everyone has signed. You can close this page.</Ending>
  if (outcome === 'declined') return <Ending icon={CircleX} tone="text-muted" title="You declined to sign">No signature was recorded. The sender can see your reason. You can close this page.</Ending>
  if (loadError) {
    if (loadError.status === 410) {
      const [title, text] = /declined/.test(loadError.message) ? ['This document was declined', 'It can no longer be signed. If that is a mistake, ask the sender for a new one.']
        : /voided/.test(loadError.message) ? ['The sender cancelled this document', 'It can no longer be signed. If you expected to sign it, ask the sender for a new one.']
        : ['The time to sign has passed', 'Ask the sender for a new link if you still want to sign.']
      return <Ending icon={Clock} tone="text-muted" title={title!}>{text}</Ending>
    }
    if (loadError.status === 404) return <Ending icon={AlertTriangle} tone="text-amber-700" title="This link doesn’t work">Open the link in the newest email you received. If it still doesn’t work, contact whoever sent you the document.</Ending>
    return (
      <Ending icon={AlertTriangle} tone="text-amber-700" title="The document could not be loaded">
        Check your connection, then try again.<br />
        <button type="button" className={`${quiet} mt-4`} onClick={() => { setLoadError(null); load().catch(fail) }}>Try again</button>
      </Ending>
    )
  }
  if (!doc) {
    return <Frame><div role="status" aria-label="Loading the document" className="animate-pulse space-y-4"><div className="h-8 w-3/4 rounded bg-ink/6" /><div className="h-4 w-1/2 rounded bg-ink/6" /><div className="h-40 rounded-xl bg-ink/4" /></div></Frame>
  }
  if (doc.signer_status === 'signed') return <Ending icon={CircleCheck} tone="text-emerald-700" title="You’ve already signed">Nothing more is needed from you.</Ending>

  const verified = doc.otp_verified
  const now = !read ? 1 : !verified ? 2 : 3
  const state = (n: number) => (n === now ? 'now' : n < now || (n === 2 && verified) ? 'done' : 'later')
  const problem = error && <p role="alert" className="mt-4 flex gap-2.5 text-[14px] text-red-700"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />{error}</p>

  return (
    <Frame>
      <p className="text-[15px] text-muted">{doc.display_name}, please sign</p>
      <h1 className="font-display text-[28px] font-bold mt-1.5 wrap-break-word">{doc.title}</h1>
      <p className="text-[14px] text-muted mt-2.5">Open until {new Date(doc.expires_at).toLocaleString(locale(), { dateStyle: 'long', timeStyle: 'short' })}</p>

      {declining ? (
        <section aria-label="Decline to sign" className="mt-8 border-t border-line pt-6">
          <h2 className="text-[18px] font-semibold">Decline to sign</h2>
          <label className="block mt-3"><span className="block text-[14.5px] text-muted mb-2">Tell the sender why, so they can correct it or contact you.</span>
            <textarea autoFocus rows={4} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} py-3 text-[16px]`} /></label>
          {problem}
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <button type="button" onClick={decline} disabled={busy !== null || reason.trim().length < 3} className={`${button} bg-red-600 hover:bg-red-700`}>{busy === 'decline' ? 'Declining…' : 'Decline to sign'}</button>
            <button type="button" className={quiet} onClick={() => { setDeclining(false); setError(null) }}>Go back</button>
          </div>
        </section>
      ) : <>
        <ol className="mt-8 border-t border-line">
          <Step n={1} title="Read the document" state={state(1)} note={<button type="button" className={quiet} disabled={busy !== null} onClick={openDocument}>Open again</button>}>
            <p className="text-[14.5px] text-muted mb-4">It opens in a new tab. Come back here when you have read all of it.</p>
            <button type="button" onClick={openDocument} disabled={busy !== null} className={`${primary} w-full sm:w-auto`}><FileText className="w-4 h-4" aria-hidden />{busy === 'open' ? 'Opening…' : 'Open the document'}</button>
            {problem}
          </Step>
          <Step n={2} title="Confirm it’s you" state={state(2)}>
            {wait === null ? <>
              <p className="text-[14.5px] text-muted mb-4">We’ll send a 6-digit code to the email address that received this link.</p>
              <button type="button" onClick={sendCode} disabled={busy !== null} className={`${primary} w-full sm:w-auto`}>{busy === 'code' ? 'Sending…' : 'Email me a code'}</button>
            </> : (
              <form onSubmit={verify}>
                <label className="block"><span className="block text-[14.5px] text-muted mb-2">Enter the code we emailed you. It works for 10 minutes.</span>
                  <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    className={`${field} h-14 max-w-60 text-[26px] font-semibold tabular-nums tracking-[0.3em]`} /></label>
                <div className="mt-4 flex flex-wrap items-center gap-5">
                  <button type="submit" disabled={busy !== null || code.length !== 6} className={primary}>{busy === 'verify' ? 'Checking…' : 'Confirm'}</button>
                  <button type="button" className={quiet} disabled={busy !== null || wait > 0} onClick={sendCode}>{wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}</button>
                </div>
              </form>
            )}
            {problem}
          </Step>
          <Step n={3} title="Sign" state={state(3)}>
            <label className="flex items-start gap-3 cursor-pointer text-[14.5px] leading-relaxed">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 w-[18px] h-[18px] accent-ficium shrink-0" />
              I have read the document and agree to sign it electronically. I understand my electronic signature is legally binding.
            </label>
            <button type="button" onClick={sign} disabled={busy !== null || !agree} className={`${primary} w-full mt-5`}>{busy === 'sign' ? 'Signing…' : `Sign as ${doc.display_name}`}</button>
            {problem}
          </Step>
        </ol>
        <button type="button" className="mt-6 text-[14px] text-muted hover:text-ink underline underline-offset-2" onClick={() => { setDeclining(true); setError(null) }}>I don’t want to sign this document</button>
      </>}
    </Frame>
  )
}
