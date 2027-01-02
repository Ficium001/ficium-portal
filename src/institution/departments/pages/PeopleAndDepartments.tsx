/** Setup › People and departments: one list says who works in the bank, what they open, what work they get and what they sign off. */
import { InlineAlert, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { SectionTabs } from '@/shared/components/SectionTabs'
import { useUrlTab } from '@/shared/lib/useUrlTab'
import { DepartmentsTab } from '../components/DepartmentsTab'
import { PeopleTab } from '../components/PeopleTab'
import { inNoDepartment, usePeople } from '../departments'

export default function PeopleAndDepartments() {
  const [tab, setTab] = useUrlTab(['departments', 'people'] as const)
  const { data: people = [], isLoading, isError } = usePeople()
  const nowhere = people.filter(inNoDepartment).length
  return (
    <PageFrame narrow>
      <SectionHeader title="People and departments" subtitle="Who works in your bank, and what each of them does. Every change needs a second person." />
      <SectionTabs idPrefix="team" label="People and departments" active={tab} onChange={setTab}
        tabs={[{ key: 'departments', label: 'Departments' }, { key: 'people', label: 'People', badge: nowhere ? `${nowhere} without a department` : undefined }]} />
      <div role="tabpanel" id={`team-panel-${tab}`} aria-labelledby={`team-tab-${tab}`} className="mt-5">
        {isError ? <InlineAlert variant="error">Your people could not be loaded. Please retry shortly.</InlineAlert>
          : tab === 'departments' ? <DepartmentsTab people={people} onPeople={() => setTab('people')} /> : <PeopleTab people={people} loading={isLoading} />}
      </div>
    </PageFrame>
  )
}
