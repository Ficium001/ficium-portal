/** On the Requests page, for people who are given requests: say when I'm away, and hand over what waits for me. */
import { useState } from 'react'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { locale } from '@/shared/lib/market'
import { useAway, useMySections } from '../hooks'

export function ImAway() {
  const { me } = useMySections()
  const away = useAway()
  const [open, setOpen] = useState(false)
  const [until, setUntil] = useState('')
  const [passOn, setPassOn] = useState(true)
  if (!me) return null
  if (me.away) return (
    <InlineAlert variant="info">You’re away{me.until && ` until ${new Date(me.until).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}`}, so new requests go to your colleagues.{' '}
      <button type="button" className="font-semibold underline" onClick={() => away.mutate({ away: false })}>I’m back</button></InlineAlert>
  )
  return (
    <>
      <Btn size="sm" variant="ghost" onClick={() => setOpen(true)}>I’m away</Btn>
      {open && (
        <Modal open onClose={() => setOpen(false)} title="Say you’re away">
          <div className="space-y-4">
            <FormField label="Last day away" hint="Leave empty if you don’t know yet."><input type="date" className={inputCls} aria-label="Last day away" value={until} onChange={(e) => setUntil(e.target.value)} /></FormField>
            <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={passOn} onChange={(e) => setPassOn(e.target.checked)} />Give the requests waiting for me to colleagues</label>
            {away.isError && <InlineAlert variant="error">{away.error.message}</InlineAlert>}
            <Btn loading={away.isPending} onClick={() => away.mutate({ away: true, until: until || null, pass_on: passOn }, { onSuccess: () => setOpen(false) })}>I’m away</Btn>
          </div>
        </Modal>
      )}
    </>
  )
}
