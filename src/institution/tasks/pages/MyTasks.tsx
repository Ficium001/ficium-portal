/** My tasks (/tasks): what colleagues asked me to do on deals, and what I asked them for. */
import { useState } from 'react'
import { ListTodo } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Btn, EmptyState, FilterPills, InlineAlert, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { DataList, Sub, optionsFrom, type Column } from '@/shared/ui/list/DataList'
import { usePipelines } from '@/institution/pipeline/hooks/usePipeline'
import { timeLeft, waitingWords } from '@/institution/pipeline/lib/steps'
import type { OpenStage, PipelineSummary } from '@/institution/pipeline/types/pipeline'
import { useTasks, type DealTask } from '../api'
import { TaskActions } from '../components/TaskActions'
import { STATE, day } from '../words'

type View = 'mine' | 'asked'

const EMPTY: Record<View, { title: string; description: string }> = {
  mine: { title: 'Nothing is with you', description: 'When a colleague gives you something to do on a deal, it appears here and you get an email.' },
  asked: { title: 'You are not waiting for anybody', description: 'Open a deal and choose Assign a task to ask a colleague for something.' },
}

const client = (t: DealTask) => t.borrower_name ?? `Ref ${t.consumer_ref}`

function columns(view: View, state: 'open' | 'closed'): Column<DealTask>[] {
  return [
    { key: 'what', label: 'What', cell: (t) => <span className="whitespace-pre-line">{t.what}{t.about_label && <Sub>About {t.about_label}</Sub>}{t.answer && <Sub>Answer: {t.answer}</Sub>}{t.messages.length > 0 && <Sub>{t.messages[t.messages.length - 1]!.by}: {t.messages[t.messages.length - 1]!.body}</Sub>}</span> },
    { key: 'deal', label: 'Deal', sort: client, cell: (t) => <><Link to={`/deals/${t.pipeline_id}`} className="font-semibold text-ficium hover:underline">{client(t)}</Link>{t.product_label && <Sub>{t.product_label}</Sub>}</> },
    view === 'mine' ? { key: 'who', label: 'Asked by', sort: (t) => t.asked_by_name, cell: (t) => (t.turn === 'asker' ? <>{t.assignee_name}<Sub>Replied to you</Sub></> : t.asked_by_me ? 'Me' : t.asked_by_name) }
      : { key: 'who', label: 'With', sort: (t) => t.assignee_name, cell: (t) => <>{t.assignee_name}{!t.assignee_can_act && t.status === 'open' && <Sub>No longer works on deals</Sub>}</> },
    state === 'open' ? { key: 'due', label: 'Due', sort: (t) => t.due_on, cell: (t) => (t.due_on ? <span className={`whitespace-nowrap ${t.late ? 'font-semibold text-red-700' : ''}`}>{day(t.due_on)}{t.late && ', late'}</span> : '—') }
      : { key: 'state', label: 'State', sort: (t) => STATE[t.status], cell: (t) => STATE[t.status] },
  ]
}

function Tasks({ view, state }: { view: View; state: 'open' | 'closed' }) {
  const { data = [], isLoading, isError } = useTasks(view, state)
  if (isError) return <InlineAlert variant="error">Your tasks could not be loaded. Try again shortly.</InlineAlert>
  return (
    <DataList id={`tasks-${view}-${state}`} label={state === 'open' ? 'Open tasks' : 'Finished tasks'} items={data} loading={isLoading} rowKey={(t) => t.id} columns={columns(view, state)}
      search={(t) => `${t.what} ${t.product_label ?? ''} ${client(t)} ${t.consumer_ref} ${t.asked_by_name} ${t.assignee_name}`} searchHint="Search tasks, deals or people"
      filters={state === 'open' ? [{ key: 'late', label: 'Due', options: [{ value: 'late', label: 'Late' }], test: (t) => t.late }]
        : [{ key: 'state', label: 'State', options: optionsFrom(data, (t) => STATE[t.status]), test: (t, v) => STATE[t.status] === v }]}
      rowActions={state === 'open' ? (t) => (t.question ? <Link to={`/deals/${t.pipeline_id}`} className="text-[13px] font-semibold text-ficium hover:underline">{t.waits_for_me ? 'Reply' : 'Open'}</Link> : <TaskActions task={t} />) : undefined}
      empty={state === 'open' ? <EmptyState icon={ListTodo} {...EMPTY[view]} /> : <p className="text-[14px] text-muted">Nothing finished yet.</p>} />
  )
}

interface Step extends OpenStage { deal: PipelineSummary }
const STEP_COLUMNS: Column<Step>[] = [
  { key: 'step', label: 'Step', sort: (s) => s.label, cell: (s) => <>{s.label}<Sub>{s.status === 'active' ? 'To do' : 'To check'}{s.department && `, ${s.department}`}</Sub></> },
  { key: 'deal', label: 'Deal', sort: (s) => s.deal.product_label, cell: (s) => <>{s.deal.product_label}<Sub>Client {s.deal.consumer_ref}</Sub></> },
  { key: 'due', label: 'Time', sort: (s) => s.due_at, cell: (s) => { const w = waitingWords(s.waiting); if (w) return <span className="text-sky-800">{w}</span>; const t = timeLeft(s.due_at); return t ? <span className={t.late ? 'font-semibold text-red-700' : t.soon ? 'font-semibold text-amber-800' : ''}>{t.text}</span> : '—' } },
]

/** Steps of deals I have, or have to check. Nothing here for a bank without departments. */
function MySteps() {
  const { data = [] } = usePipelines()
  const mine = data.flatMap((deal) => deal.open_stages.filter((s) => s.for_me).map((s) => ({ ...s, deal })))
  if (!mine.length) return null
  return (
    <section aria-label="Steps of deals" className="mb-8">
      <h2 className="text-[16px] font-semibold text-ink mb-3">Steps of deals</h2>
      <DataList id="my-steps" label="Steps of deals" items={mine} rowKey={(s) => s.id} columns={STEP_COLUMNS} initialSort={{ key: 'due', dir: 'asc' }} href={(s) => `/deals/${s.deal.id}`} empty={null} />
      <h2 className="text-[16px] font-semibold text-ink mt-8 -mb-1">Asked by colleagues</h2>
    </section>
  )
}

export default function MyTasks() {
  const [view, setView] = useState<View>('mine')
  const [finished, setFinished] = useState(false)
  return (
    <PageFrame>
      <SectionHeader title="My tasks" subtitle="The steps of deals that wait for you, what colleagues asked you to do, and what you asked them for." />
      <div className="mb-5"><FilterPills value={view} onChange={setView} options={[{ key: 'mine', label: 'With me' }, { key: 'asked', label: 'I asked for' }]} /></div>
      {view === 'mine' && <MySteps />}
      <Tasks key={view} view={view} state="open" />
      <div className="mt-8">
        {finished ? <><h2 className="text-[16px] font-semibold text-ink mb-3">Finished</h2><Tasks key={`${view}-closed`} view={view} state="closed" /></>
          : <Btn size="sm" variant="ghost" onClick={() => setFinished(true)}>Show finished tasks</Btn>}
      </div>
    </PageFrame>
  )
}
