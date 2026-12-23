/**
 * Onboarding (/onboarding) — what a new bank sends Ficium before it can go live.
 *
 * Four steps: what you need, documents, how you connect, check and send. Each document is uploaded
 * and recorded as soon as it is chosen, so nothing is lost by leaving; the answers about connecting
 * are kept in this tab until they are sent. The step is in the address (?step=).
 *
 * GET /onboarding/requirements is the same rule the compliance review uses (db/049).
 * POST /onboarding/submit moves the bank to commercial review; it works once, by an administrator.
 */
import { useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CircleCheck } from 'lucide-react'
import { useMyInstitution } from '@/institution/hooks/useInstitution'
import { DOC_ACCEPT, DOC_RULES, uploadDocument } from '@/institution/lib/uploadDocument'
import { Btn, FormField, InlineAlert, SkeletonCard, inputCls } from '@/institution/components/primitives'
import { portalApi, PortalApiError } from '@/shared/lib/portalApi'
import FiciumLogo from '@/shared/ui/FiciumLogo'

interface Requirement { doc_type_id: string; code: string; label: string; description: string | null; uploaded: boolean }
interface Prefs {
  deploymentModel: 'saas' | 'paas' | 'on_prem'
  integrationMode: 'portal' | 'webhook' | 'api_pull' | 'core_banking'
  itContactName: string; itContactEmail: string; webhookUrl: string; expectedVolume: string
}

const STEPS = ['What you need', 'Documents', 'How you connect', 'Check and send'] as const
const REQS_QK = ['onboarding', 'requirements'] as const
const DRAFT = 'ficium_onboarding'
const EMPTY: Prefs = { deploymentModel: 'saas', integrationMode: 'portal', itContactName: '', itContactEmail: '', webhookUrl: '', expectedVolume: '' }

const HOSTING = [
  { key: 'saas', label: 'Hosted by Ficium', about: 'The quickest to set up. Ficium runs everything.' },
  { key: 'paas', label: 'In your own cloud', about: 'Runs in your AWS or Azure account.' },
  { key: 'on_prem', label: 'In your data centre', about: 'Runs entirely on your premises. Your IT team leads the set-up.' },
] as const
const CONNECTION = [
  { key: 'portal', label: 'Use the portal only', about: 'Your team works here. Nothing to integrate.' },
  { key: 'webhook', label: 'Ficium tells your system', about: 'We call your address when something happens (webhooks).' },
  { key: 'api_pull', label: 'Your system asks Ficium', about: 'Your system reads from our API on its own schedule.' },
  { key: 'core_banking', label: 'Connect your core banking', about: 'A deeper integration, set up together with Ficium.' },
] as const
const VOLUMES: Record<string, string> = { lt50: 'Fewer than 50', '50-200': '50 to 200', '200-1000': '200 to 1,000', gt1000: 'More than 1,000' }
const callsBack = (p: Prefs) => p.integrationMode === 'webhook' || p.integrationMode === 'api_pull'

/** What still has to be answered in "How you connect". */
function prefsProblems(p: Prefs): string[] {
  const out: string[] = []
  if (!p.itContactName.trim()) out.push('Give the name of your IT contact.')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.itContactEmail.trim())) out.push('Give your IT contact’s email address.')
  if (callsBack(p) && p.webhookUrl.trim() && !/^https:\/\/[^\s/]+/.test(p.webhookUrl.trim())) out.push('The address must start with https://.')
  return out
}

function readDraft(): Prefs {
  try { return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') as Partial<Prefs>) } } catch { return EMPTY }
}

function Frame({ bank, aside, children }: { bank?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-white text-ink">
      <header className="h-14 border-b border-line flex items-center gap-2.5 px-4 sm:px-6">
        <FiciumLogo heightPx={22} className="-ml-2 -mr-1.5" />
        <span className="text-[14.5px] font-semibold truncate">{bank ?? 'Ficium'}</span>
        <Link to="/dashboard" className="ml-auto text-[14px] font-semibold text-ficium hover:underline whitespace-nowrap">Go to the portal</Link>
      </header>
      <div className={`mx-auto px-4 sm:px-6 py-8 lg:py-14 ${aside ? 'max-w-[1000px] lg:grid lg:grid-cols-[220px_1fr] lg:gap-16' : 'max-w-[640px]'}`}>
        {aside}
        <main className="max-w-[640px] min-w-0">{children}
          <p className="mt-12 text-[13.5px] text-muted">Questions? <a href="mailto:institutions@ficium.mu" className="font-semibold text-ficium hover:underline">institutions@ficium.mu</a></p>
        </main>
      </div>
    </div>
  )
}

function StepList({ at, done, go }: { at: number; done: boolean[]; go: (n: number) => void }) {
  return (
    <nav aria-label="Steps" className="mb-8 lg:mb-0">
      <p className="lg:hidden text-[13.5px] text-muted">Step {at + 1} of {STEPS.length}</p>
      <div className="lg:hidden mt-2 grid grid-cols-4 gap-1.5" aria-hidden>
        {STEPS.map((s, i) => <span key={s} className={`h-1 rounded-full ${i <= at ? 'bg-ficium' : 'bg-ink/10'}`} />)}
      </div>
      <ol className="hidden lg:block space-y-1">
        {STEPS.map((s, i) => {
          const open = i <= at || done.slice(0, i).every(Boolean)
          return (
            <li key={s}>
              <button type="button" disabled={!open} aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}
                className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left text-[14px] focus-visible:outline-2 focus-visible:outline-ficium ${i === at ? 'bg-ficium/9 text-ficium font-semibold' : open ? 'text-ink hover:bg-rail' : 'text-muted'}`}>
                <span className={`w-5 h-5 rounded-full grid place-items-center text-[12px] font-semibold shrink-0 ${done[i] && i !== at ? 'bg-emerald-700 text-white' : i === at ? 'bg-ficium text-white' : 'bg-ink/8 text-muted'}`}>
                  {done[i] && i !== at ? <Check className="w-3 h-3" aria-label="Done" /> : i + 1}
                </span>{s}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

const Title = ({ children, about }: { children: ReactNode; about: ReactNode }) => (
  <div className="mb-7"><h1 className="font-display text-[28px] font-bold">{children}</h1><p className="text-[15px] text-muted mt-2.5">{about}</p></div>
)
const Foot = ({ back, children }: { back?: () => void; children: ReactNode }) => (
  <div className="mt-9 flex items-center justify-between gap-3">{back ? <Btn variant="ghost" onClick={back}>Back</Btn> : <span />}{children}</div>
)

function DocumentRow({ r }: { r: Requirement }) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const send = useMutation({
    mutationFn: (file: File) => uploadDocument(r.doc_type_id, file),
    onSuccess: () => Promise.all([REQS_QK, ['documents'], ['compliance']].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  })
  const have = r.uploaded || send.isSuccess
  return (
    <li className="py-4 border-b border-line">
      <div className="flex items-start gap-3.5">
        {have ? <CircleCheck className="w-5 h-5 mt-0.5 text-emerald-700 shrink-0" aria-label="Received" /> : <span className="w-5 h-5 mt-0.5 rounded-full border-2 border-ink/20 shrink-0" aria-hidden />}
        <div className="flex-1 min-w-0">
          <p className="text-[14.5px] font-semibold">{r.label}</p>
          {r.description && <p className="text-[13.5px] text-muted mt-0.5">{r.description}</p>}
          <p role="status" className="text-[13.5px] mt-1">
            {send.isPending ? <span className="text-muted">Sending {send.variables.name}…</span>
              : send.isSuccess ? <span className="text-emerald-800">{send.variables.name} received</span>
              : r.uploaded ? <span className="text-emerald-800">Received</span> : null}
          </p>
          {send.isError && <p role="alert" className="text-[13.5px] text-red-700 mt-1">{send.error.message}</p>}
        </div>
        <Btn size="sm" variant="secondary" loading={send.isPending} onClick={() => input.current?.click()}>{have ? 'Replace' : 'Choose file'}</Btn>
        <input ref={input} type="file" accept={DOC_ACCEPT} aria-label={r.label} className="sr-only" tabIndex={-1}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send.mutate(f) }} />
      </div>
    </li>
  )
}

function Choice<K extends string>({ title, name, options, value, onChange }: {
  title: string; name: string; options: readonly { key: K; label: string; about: string }[]; value: K; onChange: (k: K) => void
}) {
  return (
    <fieldset className="mb-8">
      <legend className="text-[15px] font-semibold mb-2.5">{title}</legend>
      <div className="border border-line rounded-xl divide-y divide-line overflow-hidden">
        {options.map((o) => (
          <label key={o.key} className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-rail has-checked:bg-ficium/5 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ficium">
            <input type="radio" name={name} checked={value === o.key} onChange={() => onChange(o.key)} className="mt-1 accent-ficium" />
            <span><span className="block text-[14px] font-semibold">{o.label}</span><span className="block text-[13.5px] text-muted">{o.about}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** After sending: what happens next, and what can be done meanwhile. */
function Sent({ bank }: { bank: string }) {
  return (
    <Frame bank={bank}>
      <CircleCheck className="w-9 h-9 text-emerald-700 mb-4" aria-hidden />
      <Title about="Ficium is reviewing your documents and will contact your bank within 2 business days. Approval usually takes 5 to 10 business days.">Your application is with Ficium</Title>
      <h2 className="text-[15px] font-semibold pb-2.5 border-b border-line">While you wait</h2>
      <ul>
        {[
          { to: '/setup?section=institution&tab=documents', main: 'Check your documents', sub: 'See what is approved, and replace anything that was not accepted.' },
          { to: '/setup?section=team', main: 'Add your people', sub: 'And the groups that decide what each can open.' },
          { to: '/setup', main: 'Set up the rest', sub: 'Products, approval rules and integrations. The marketplace opens once you are approved.' },
        ].map((l) => (
          <li key={l.to} className="border-b border-line"><Link to={l.to} className="block py-3.5 -mx-2 px-2 rounded-lg hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
            <span className="block text-[14.5px] font-semibold">{l.main}</span><span className="block text-[13.5px] text-muted mt-0.5">{l.sub}</span></Link></li>
        ))}
      </ul>
    </Frame>
  )
}

export default function InstitutionOnboarding() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { data: bank, isLoading } = useMyInstitution()
  const registered = bank?.onboarding_stage === 'registered'
  const reqs = useQuery<Requirement[]>({ queryKey: REQS_QK, queryFn: () => portalApi.get('/onboarding/requirements'), enabled: registered, retry: false })
  const [prefs, setPrefs] = useState<Prefs>(readDraft)
  const [showProblems, setShowProblems] = useState(false)
  const set = (patch: Partial<Prefs>) => setPrefs((p) => {
    const next = { ...p, ...patch }
    try { sessionStorage.setItem(DRAFT, JSON.stringify(next)) } catch { /* private window: not kept */ }
    return next
  })
  const send = useMutation({
    mutationFn: () => portalApi.post('/onboarding/submit', {
      deployment_model: prefs.deploymentModel, integration_mode: prefs.integrationMode,
      it_contact_name: prefs.itContactName.trim(), it_contact_email: prefs.itContactEmail.trim(),
      webhook_url: (callsBack(prefs) && prefs.webhookUrl.trim()) || null, expected_volume: prefs.expectedVolume || null,
    }),
    onSuccess: async () => {
      try { sessionStorage.removeItem(DRAFT) } catch { /* nothing kept */ }
      await qc.invalidateQueries({ queryKey: ['institution'] })
    },
  })

  if (isLoading || (registered && reqs.isLoading)) return <Frame><SkeletonCard /></Frame>
  if (!bank) return <Frame><InlineAlert variant="error">Your bank’s details could not be loaded. Refresh the page to try again.</InlineAlert></Frame>
  if (send.isSuccess || bank.onboarding_stage === 'commercial_review') return <Sent bank={bank.name} />
  // Past this point the documents have a page of their own.
  if (!registered) return <Navigate to={bank.approved ? '/dashboard' : '/setup?section=institution&tab=documents'} replace />
  if (reqs.isError || !reqs.data) {
    const admins = reqs.error instanceof PortalApiError && reqs.error.status === 403
    return <Frame bank={bank.name}><Title about={admins ? 'Ask your bank’s administrator to complete it.' : 'Refresh the page to try again.'}>{admins ? 'Only an administrator can do the onboarding' : 'Onboarding could not be loaded'}</Title></Frame>
  }

  const docs = reqs.data
  const missing = docs.filter((d) => !d.uploaded).length
  const problems = prefsProblems(prefs)
  const done = [true, missing === 0, problems.length === 0, false]
  // Never past a step that isn't finished, whatever the address says.
  const asked = Math.min(Math.max(Number(params.get('step') ?? 1) - 1 || 0, 0), 3)
  const firstOpen = done.findIndex((d) => !d)
  const at = Math.min(asked, firstOpen)
  const go = (n: number) => { setShowProblems(false); setParams(n === 0 ? {} : { step: String(n + 1) }); window.scrollTo(0, 0) }
  const label = <K extends string>(list: readonly { key: K; label: string }[], k: K) => list.find((o) => o.key === k)?.label

  return (
    <Frame bank={bank.name} aside={<StepList at={at} done={done} go={go} />}>
      {at === 0 && <>
        <Title about="Ficium needs a few things before your bank can go live. It takes about 10 minutes, and you can stop and come back.">Welcome, {bank.name}</Title>
        <h2 className="text-[15px] font-semibold pb-2.5 border-b border-line">Have these ready</h2>
        <ul>
          {docs.map((d) => <li key={d.doc_type_id} className="py-3 border-b border-line text-[14.5px] flex justify-between gap-4"><span>{d.label}</span>{d.uploaded && <span className="text-[13.5px] text-emerald-800">Received</span>}</li>)}
          <li className="py-3 border-b border-line text-[14.5px]">The name and email of your IT contact</li>
        </ul>
        <p className="text-[14px] text-muted mt-5">After you send it, Ficium contacts you within 2 business days. Approval usually takes 5 to 10 business days.</p>
        <Foot><Btn onClick={() => go(1)}>Start</Btn></Foot>
      </>}

      {at === 1 && <>
        <Title about={`Ficium’s compliance team checks each one before your bank can bid. ${DOC_RULES}.`}>Documents</Title>
        <ul className="border-t border-line">{docs.map((d) => <DocumentRow key={d.doc_type_id} r={d} />)}</ul>
        <p className="text-[13.5px] text-muted mt-5">Files are encrypted and only authorised Ficium staff can open them. They are never shared with clients.</p>
        <Foot back={() => go(0)}><span className="flex items-center gap-4">{missing > 0 && <span className="text-[13.5px] text-muted">{missing} still needed</span>}<Btn disabled={missing > 0} onClick={() => go(2)}>Continue</Btn></span></Foot>
      </>}

      {at === 2 && <form noValidate onSubmit={(e) => { e.preventDefault(); if (problems.length) setShowProblems(true); else go(3) }}>
        <Title about="Ficium contacts your IT team once you are approved.">How you connect</Title>
        <Choice title="Where Ficium runs" name="hosting" options={HOSTING} value={prefs.deploymentModel} onChange={(deploymentModel) => set({ deploymentModel })} />
        <Choice title="How your systems connect" name="connection" options={CONNECTION} value={prefs.integrationMode} onChange={(integrationMode) => set({ integrationMode })} />
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-5">
            <FormField label="IT contact’s name" required><input aria-label="IT contact’s name" value={prefs.itContactName} maxLength={200} onChange={(e) => set({ itContactName: e.target.value })} className={inputCls} /></FormField>
            <FormField label="IT contact’s email" required><input aria-label="IT contact’s email" type="email" value={prefs.itContactEmail} maxLength={254} onChange={(e) => set({ itContactEmail: e.target.value })} className={inputCls} /></FormField>
          </div>
          {callsBack(prefs) && <FormField label="Your system’s address (optional)" hint="It must start with https://. You can add it later in Setup, Webhooks."><input aria-label="Your system’s address" type="url" value={prefs.webhookUrl} maxLength={500} placeholder="https://" onChange={(e) => set({ webhookUrl: e.target.value })} className={inputCls} /></FormField>}
          <FormField label="Offers you expect to make a month (optional)">
            <select aria-label="Offers you expect to make a month" value={prefs.expectedVolume} onChange={(e) => set({ expectedVolume: e.target.value })} className={inputCls}>
              <option value="">Not sure yet</option>{Object.entries(VOLUMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </FormField>
        </div>
        {showProblems && problems.length > 0 && <div className="mt-6"><InlineAlert variant="error">{problems.map((p) => <p key={p}>{p}</p>)}</InlineAlert></div>}
        <Foot back={() => go(1)}><Btn type="submit">Continue</Btn></Foot>
      </form>}

      {at === 3 && <>
        <Title about="Sending it starts Ficium’s review. You can still replace documents afterwards.">Check and send</Title>
        {([
          { step: 1, title: 'Documents', rows: docs.map((d): [string, string] => [d.label, 'Received']) },
          { step: 2, title: 'How you connect', rows: [
            ['Where Ficium runs', label(HOSTING, prefs.deploymentModel)], ['Your systems', label(CONNECTION, prefs.integrationMode)],
            ...(callsBack(prefs) && prefs.webhookUrl.trim() ? [['Address', prefs.webhookUrl.trim()]] : []),
            ['IT contact', `${prefs.itContactName}, ${prefs.itContactEmail}`], ['Offers a month', VOLUMES[prefs.expectedVolume] ?? 'Not sure yet'],
          ] as [string, string][] },
        ]).map((g) => (
          <section key={g.title} aria-label={g.title} className="mb-8">
            <div className="flex justify-between items-baseline pb-2.5 border-b border-line"><h2 className="text-[15px] font-semibold">{g.title}</h2>
              <button type="button" onClick={() => go(g.step)} className="text-[13.5px] font-semibold text-ficium hover:underline">Change</button></div>
            <dl>{g.rows.map(([k, v]) => <div key={k} className="grid sm:grid-cols-[200px_1fr] gap-x-5 py-2.5 border-b border-line text-[14px]"><dt className="text-muted">{k}</dt><dd className="font-medium wrap-break-word">{v}</dd></div>)}</dl>
          </section>
        ))}
        <p className="text-[14px]">By sending this, you confirm that the documents are genuine and that {bank.legal_name || bank.name}’s board has authorised this application.</p>
        {send.isError && <div className="mt-5"><InlineAlert variant="error">{send.error.message}</InlineAlert></div>}
        <Foot back={() => go(2)}><Btn loading={send.isPending} onClick={() => send.mutate()}>Send to Ficium</Btn></Foot>
      </>}
    </Frame>
  )
}
