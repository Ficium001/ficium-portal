/** What this person is also emailed. New requests are their choice; a client who accepted never is. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { InlineAlert } from '@/institution/components/primitives'
import { chooseMyEmails, getMyEmails, type NewRequestEmails } from '../api/notificationsApi'

const CHOICES: [NewRequestEmails, string][] = [['at_once', 'Straight away'], ['daily', 'Once a day, at 8:00'], ['off', 'Never']]

export function MyEmails() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['my-emails'], queryFn: getMyEmails })
  const choose = useMutation({ mutationFn: chooseMyEmails, onSuccess: (d) => qc.setQueryData(['my-emails'], d) })
  if (!data) return null
  const now = choose.isPending ? choose.variables : data.new_requests
  return (
    <section className="bg-white rounded-xl border border-line p-5 mb-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label htmlFor="new-request-emails" className="text-[14px] font-semibold text-ink">Email me about new requests</label>
        <select id="new-request-emails" value={now} disabled={choose.isPending} onChange={(e) => choose.mutate(e.target.value as NewRequestEmails)}
          className="h-10 rounded-lg border border-line bg-white px-3 text-[14px] text-ink">
          {CHOICES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <p className="text-[13px] text-muted mt-2">Emails go to {data.email}. When a client accepts an offer you made, we always email you.</p>
      {choose.isError && <div className="mt-3"><InlineAlert variant="error" onDismiss={choose.reset}>{choose.error.message}</InlineAlert></div>}
    </section>
  )
}
