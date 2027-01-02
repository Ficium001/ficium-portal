/**
 * Setup › Workflows — where work goes: which department gets a new request, then each
 * product's deal workflow: its stages, who does them, which one decides credit, and the
 * documents each stage waits for.
 */
import { PageFrame } from '@/shared/components/PageFrame'
import { SectionHeader } from '@/institution/components/primitives'
import { Link } from 'react-router-dom'
import { HOURS_PAGE, hoursWords, useCalendarState } from '@/institution/settings/lib/workCalendar'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { ClientWait } from '@/institution/workflows/ClientWait'
import { NewRequests } from '@/institution/workflows/NewRequests'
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
        title="Workflows"
        subtitle="Where a client's request goes, and the stages a deal goes through once the client accepts. Each product starts with a standard workflow: change it to match how your bank works."
      />
      <HoursLine />
      <NewRequests />
      <ClientWait />
      <Workflows />
    </PageFrame>
  )
}
