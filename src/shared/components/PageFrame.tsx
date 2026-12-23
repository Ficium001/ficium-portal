/** The one page layout: same margins and width everywhere. The shell owns <main>. */
import type { ReactNode } from 'react'

export function PageFrame({ children, narrow = false }: { children: ReactNode; /** For forms, which read badly when wide. */ narrow?: boolean }) {
  return <div className={`px-4 sm:px-6 lg:px-10 pt-6 lg:pt-8 pb-20 ${narrow ? 'max-w-[900px]' : 'max-w-[1280px]'}`}>{children}</div>
}
