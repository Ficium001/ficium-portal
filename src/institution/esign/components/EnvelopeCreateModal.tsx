/**
 * @component EnvelopeCreateModal
 * @description
 *   Sends an existing document for signature: pick a document generated
 *   for this deal or one from the document library, confirm the borrower,
 *   choose the countersigner and the expiry window. For the offer itself,
 *   SendOfferModal does all of this in one step.
 *
 *   There is no document-type choice: the server derives it from the
 *   template the document came from, and every envelope on a deal needs the
 *   deal's credit approval whatever its type. There is no free-text storage
 *   path either: only documents the institution already holds can be sent.
 *
 * @dataSource useCreateEnvelope → ficium-portal-api POST /esign/envelopes
 * @owner Ficium Engineering
 */
import { currency } from '@/shared/lib/market'
import { useState } from 'react'
import { Send } from 'lucide-react'
import { useCreateEnvelope } from '@/institution/esign/hooks/useEsign'
import { useEntityGenerations, useDocTemplates } from '@/institution/doc-templates/hooks/useDocTemplates'
import { esignEntityTypeForCategory } from '@/shared/lib/entities'
import type { EsignEntityType } from '@/shared/lib/entities'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { nameOf, useActivePeople } from '@/institution/departments/departments'
import { useDocuments } from '@/institution/hooks/useInstitution'
import { PortalApiError } from '@/shared/lib/portalApi'
import { Modal, Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'


export function EnvelopeCreateModal({
  onClose,
  dealId,
  presetTitle,
  presetBorrowerName,
  presetBorrowerEmail,
  presetApprovalInstanceId,
}: {
  onClose: () => void
  /** The deal (loan_pipeline id) this envelope belongs to. Envelopes are only raised from a deal. */
  dealId: string
  presetTitle?: string
  /** Revealed borrower identity from the deal, so the officer doesn't retype it. */
  presetBorrowerName?: string | null
  presetBorrowerEmail?: string | null
  /** Approval decision that authorised this envelope, when raised from an approval. */
  presetApprovalInstanceId?: string
}) {
  const create = useCreateEnvelope()
  const { data: docs }  = useDocuments()
  const { data: users } = useActivePeople()

  const [entityType, setEntityType]   = useState<EsignEntityType>('custom')
  const [title, setTitle]             = useState(presetTitle ?? '')
  const [documentPath, setDocumentPath] = useState('')
  const [generationId, setGenerationId] = useState<string | null>(null)
  const [expiresHours, setExpiresHours] = useState(72)
  const [borrowerName, setBorrowerName]   = useState(presetBorrowerName ?? '')
  const [borrowerEmail, setBorrowerEmail] = useState(presetBorrowerEmail ?? '')
  const [counterRef, setCounterRef]       = useState('')
  const [error, setError] = useState<string | null>(null)

  // Documents generated from a doc template against this deal. Previously the
  // picker only offered the compliance document library (`/documents`), so a
  // loan agreement generated for this very deal never appeared and the operator
  // had to paste its storage path by hand.
  // Both of these hit the doc-templates router, which is guarded by
  // require_module('inst:doctemplates'). A role can hold inst:esign without
  // it (Signatures tab but no Documents tab), so skip the calls without that module
  // instead of firing requests that are guaranteed to 403. The picker then
  // falls back to the document library alone.
  const canReadTemplates = useModuleAccess('inst:doctemplates').allowed
  const { data: generations } = useEntityGenerations(
    'loan_pipeline', canReadTemplates ? dealId : null,
  )
  const { data: allTemplates } = useDocTemplates({ enabled: canReadTemplates })
  const signableGenerations = (generations ?? []).filter(
    g => g.status === 'generated' && (g.output_pdf_path || g.output_docx_path),
  )

  /**
   * Entity type implied by a generated document's template category.
   *
   * Without this the operator picks a generated loan agreement and then picks
   * "Document type" separately, so the two can disagree and the envelope is
   * filed under the wrong kind. When the document came from a template we know
   * its category, so derive rather than ask.
   */
  const applyGenerationEntityType = (generationId: string) => {
    const gen = signableGenerations.find(g => g.id === generationId)
    const tpl = allTemplates?.find(t => t.id === gen?.template_id)
    if (tpl) setEntityType(esignEntityTypeForCategory(tpl.doc_category))
  }

  const countersigner = users?.find(u => u.id === counterRef)

  const canSubmit =
    title.trim() !== '' && documentPath.trim() !== '' &&
    borrowerName.trim() !== '' && /\S+@\S+\.\S+/.test(borrowerEmail) &&
    countersigner != null && !create.isPending

  const submit = async () => {
    if (!canSubmit || !countersigner) return
    setError(null)
    try {
      await create.mutateAsync({
        entity_type: entityType,
        entity_id: dealId,
        approval_instance_id: presetApprovalInstanceId,
        title: title.trim(),
        document_path: documentPath.trim(),
        doc_generation_id: generationId ?? undefined,
        expires_hours: expiresHours,
        borrower_name: borrowerName.trim(),
        borrower_email: borrowerEmail.trim(),
        countersigner_name: countersigner.full_name ?? countersigner.email ?? 'Institution signer',
        countersigner_email: countersigner.email ?? '',
        countersigner_ref: countersigner.id,
      })
      onClose()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : 'Could not create the envelope. Please retry.')
    }
  }

  return (
    <Modal open onClose={onClose} title="New signature envelope" width="max-w-xl">
      <div className="space-y-4">
        {error && <InlineAlert variant="error">{error}</InlineAlert>}


        <FormField label="Envelope title" required hint="Shown to the borrower on the signing page and in emails.">
          <input className={inputCls} value={title} onChange={e => setTitle(e.target.value)} placeholder={`Home loan offer letter — ${currency()} 4,500,000`} />
        </FormField>

        <FormField
          label="Source document"
          required
          hint="A PDF in the institution-docs storage bucket. Its SHA-256 is fixed at creation and verified again at sealing."
        >
          {(signableGenerations.length > 0 || (docs && docs.length > 0)) ? (
            <select
              className={inputCls}
              value={documentPath}
              onChange={e => {
                const path = e.target.value
                setDocumentPath(path)
                // Track the generation when the chosen document came from a
                // template, so the envelope records what produced it.
                const gen = signableGenerations.find(
                  g => (g.output_pdf_path ?? g.output_docx_path) === path,
                )
                setGenerationId(gen?.id ?? null)
                if (gen) applyGenerationEntityType(gen.id)
              }}
            >
              <option value="">Choose a document…</option>
              {signableGenerations.length > 0 && (
                <optgroup label="Generated for this deal">
                  {signableGenerations.map(g => {
                    const path = g.output_pdf_path ?? g.output_docx_path ?? ''
                    const when = g.generated_at ? new Date(g.generated_at).toLocaleDateString() : 'pending'
                    return (
                      <option key={g.id} value={path}>
                        {path.split('/').pop()} — generated {when}
                      </option>
                    )
                  })}
                </optgroup>
              )}
              {docs && docs.length > 0 && (
                <optgroup label="Document library">
                  {docs.map(d => (
                    <option key={d.id} value={d.storage_path}>{d.file_name} ({d.doc_type_label})</option>
                  ))}
                </optgroup>
              )}
            </select>
          ) : (
            <p className="text-[13px] text-muted">
              No documents yet. Use <span className="font-semibold text-ink">Send offer</span> to
              generate the offer from your template, or add a file to the document library first.
            </p>
          )}
        </FormField>

        <div className="border-t border-line pt-4">
          <p className="text-[13px] font-bold text-ink mb-3">Signer 1 — borrower</p>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Full name" required>
              <input className={inputCls} value={borrowerName} onChange={e => setBorrowerName(e.target.value)} />
            </FormField>
            <FormField label="Email" required hint="The signing link and verification codes go here.">
              <input className={inputCls} type="email" value={borrowerEmail} onChange={e => setBorrowerEmail(e.target.value)} />
            </FormField>
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <p className="text-[13px] font-bold text-ink mb-3">Signer 2 — institution countersigner</p>
          <FormField label="Who signs for the bank" required hint="Countersigns last. On a joint deal, everyone who borrows gets their own link and signs first. Cannot be changed once sent.">
            <select className={inputCls} value={counterRef} onChange={e => setCounterRef(e.target.value)}>
              <option value="">Choose a colleague…</option>
              {users?.map(u => (
                <option key={u.id} value={u.id}>{nameOf(u)}</option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField label="Signing window" hint="The envelope expires if not fully signed within this window.">
          <select className={inputCls} value={expiresHours} onChange={e => setExpiresHours(Number(e.target.value))}>
            <option value={24}>24 hours</option>
            <option value={72}>72 hours</option>
            <option value={168}>7 days</option>
            <option value={336}>14 days</option>
          </select>
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn icon={Send} onClick={submit} loading={create.isPending} disabled={!canSubmit}>
            Create and send
          </Btn>
        </div>
      </div>
    </Modal>
  )
}
