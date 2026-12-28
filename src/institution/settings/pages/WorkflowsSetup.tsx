/**
 * Setup › Workflows — each product's deal workflow: its stages, which one decides
 * credit, and the documents each stage waits for.
 * (Was Settings › Pipelines.)
 */
import { PageFrame } from '@/shared/components/PageFrame'
import { SectionHeader } from '@/institution/components/primitives'
import { ClientWait } from '@/institution/workflows/ClientWait'
import { Workflows } from '@/institution/workflows/Workflows'

export default function WorkflowsSetup() {
  return (
    <PageFrame>
      <SectionHeader
        title="Deal workflows"
        subtitle="When a client accepts your offer, the deal follows its product's workflow, stage by stage. Each product starts with a standard one: change it to match how your bank works."
      />
      <ClientWait />
      <Workflows />
    </PageFrame>
  )
}
