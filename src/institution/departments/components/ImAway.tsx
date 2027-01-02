/** For people who are given requests or steps of deals: say when I'm away, and who takes what waits for me. */
import { useState } from 'react'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { locale } from '@/shared/lib/market'
import { useMyAccess } from '@/shared/hooks/useMyAccess'
import { handOver, useAway, useCases, useMine } from '../departments'
import { openWords } from './HandOver'

const SHARE = '@share', KEEP = '@keep'

function SayAway({ id, onClose }: { id: string; onClose: () => void }) {
  const away = useAway()
  const { data: has } = useCases(id)
  const [until, setUntil] = useState('')
  const [to, setTo] = useState(SHARE)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const open = has ? openWords(has) : ''
  const go = async () => {
    setBusy(true); setError(null)
    try {
      // What one colleague can't take is shared out with the rest.
      if (![SHARE, KEEP].includes(to)) await handOver(id, { to })
      await away.mutateAsync({ away: true, until: until || null, pass_on: to !== KEEP })
      onClose()
    } catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Please try again.') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Say you’re away">
      <div className="space-y-4">
        <FormField label="Last day away" hint="Leave it empty if you don’t know yet."><input type="date" className={inputCls} aria-label="Last day away" value={until} onChange={(e) => setUntil(e.target.value)} /></FormField>
        {open && (
          <FormField label={`Who takes what you have open: ${open}`}>
            <select className={inputCls} aria-label="Who takes what you have open" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value={SHARE}>My departments share it out</option>
              {has?.can_hand_over && has.colleagues.map((c) => <option key={c.id} value={c.id} disabled={c.away}>{c.name}, {c.departments}{c.away ? ', away' : ''}</option>)}
              <option value={KEEP}>Nobody, it stays with me</option>
            </select>
          </FormField>
        )}
        {error && <InlineAlert variant="error">{error}</InlineAlert>}
        <Btn loading={busy} onClick={go}>I’m away</Btn>
      </div>
    </Modal>
  )
}

/** part: the button for the top of a page, or the notice under it. Only one of them shows at a time. */
export function ImAway({ part }: { part: 'button' | 'notice' }) {
  const { me } = useMine()
  const { data: mine } = useMyAccess()
  const away = useAway()
  const [open, setOpen] = useState(false)
  if (!me || !mine) return null
  if (part === 'notice') return !me.away ? null : (
    <div className="mb-4"><InlineAlert variant="info">You’re away{me.until && ` until ${new Date(me.until).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}`}, so new work goes to your colleagues.{' '}
      <button type="button" className="font-semibold underline" onClick={() => away.mutate({ away: false })}>I’m back</button></InlineAlert></div>
  )
  return me.away ? null : <><Btn size="sm" variant="secondary" onClick={() => setOpen(true)}>I’m away</Btn>{open && <SayAway id={mine.member_id} onClose={() => setOpen(false)} />}</>
}
