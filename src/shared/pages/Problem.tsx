import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import FiciumLogo from '@/shared/ui/FiciumLogo'

/** What a person sees at an address that does not exist, or when the whole page failed. */
function Problem({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <main className="min-h-dvh bg-white flex items-center justify-center px-6 py-8">
      <div className="w-full max-w-[380px]">
        <p className="flex items-center gap-3 mb-10">
          <FiciumLogo heightPx={26} className="-ml-3.5 -mr-1.5" />
          <span className="font-display font-bold text-[19px] text-ink">Ficium</span>
        </p>
        <h1 className="font-display text-[32px] font-bold text-ink">{title}</h1>
        <p className="text-[15px] text-muted mt-3">{text}</p>
        <button type="button" onClick={onAction}
          className="mt-7 w-full h-12 rounded-lg bg-ficium hover:bg-ficium-deep text-white font-semibold text-[15.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium">
          {action}
        </button>
      </div>
    </main>
  )
}

export function PageNotFound() {
  const navigate = useNavigate()
  return <Problem title="Page not found" text="Check the address, or start again from the dashboard."
    action="Go to the dashboard" onAction={() => navigate('/dashboard')} />
}

/** Ficium does not answer. Nobody is signed out for that. */
export function Unreachable({ onRetry }: { onRetry: () => void }) {
  useEffect(() => {
    window.addEventListener('online', onRetry)
    return () => window.removeEventListener('online', onRetry)
  }, [onRetry])
  return <Problem title="We can’t reach Ficium" text="You’re still signed in. Check your connection and try again."
    action="Try again" onAction={onRetry} />
}

export function PageFailed() {
  return <Problem title="Something went wrong" text="Reload the page. If it happens again, tell Ficium what you were doing."
    action="Reload" onAction={() => window.location.reload()} />
}
