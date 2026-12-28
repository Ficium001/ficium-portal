/**
 * Setup › Workflows — each product's deal workflow: its stages, which one decides
 * credit, and the documents each stage waits for.
 * (Was Settings › Pipelines.)
 */
import { PageFrame } from '@/shared/components/PageFrame'
import { SectionHeader } from '@/institution/components/primitives'
import { Link } from 'react-router-dom'
import { HOURS_PAGE, hoursWords, useCalendarState } from '@/institution/settings/lib/workCalendar'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { ClientWait } from '@/institution/workflows/ClientWait'
import { Workflows } from '@/institution/workflows/Workflows'

/** The time allowed for a stage means little without knowing which hours count. */
function HoursLine() {
  const { data } = useCalendarState()
  const mayChange = useModuleAccess('inst:settings').allowed
  if (!data) return null
  return (
    <p className="mb-5 rounded-2xl border border-border bg-white px-4 py-3 text-[13.5px] text-ink">
      The time of a stage counts {data.calendar ? <>in your working hours: <strong className="font-semibold">{hoursWords(data.calendar)}</strong>.</> : <><strong className="font-semibold">day and night</strong>, weekends too.</>}
      {mayChange && <> <Link to={HOURS_PAGE} className="font-semibold underline">{data.calendar ? 'Working hours and days off' : 'Set your working hours'}</Link></>}
    </p>
  )
}

export default function WorkflowsSetup() {
  return (
    <PageFrame>
      <SectionHeader
        title="Deal workflows"
        subtitle="When a client accepts your offer, the deal follows its product's workflow, stage by stage. Each product starts with a standard one: change it to match how your bank works."
      />
      <HoursLine />
      <ClientWait />
      <Workflows />
    </PageFrame>
  )
}
