/**
 * /setup — how the bank is configured. On its own: every page of Setup and what it is for.
 * With ?section=<key>: that page, contributed by its module (manifest.setupSections).
 */
import { Link, useSearchParams } from 'react-router-dom'
import { SETUP_SECTIONS } from '@/app/registry/select'
import { SETUP_NAV, visibleNav } from '@/app/registry/nav'
import { useMyInstitution } from '@/institution/hooks/useInstitution'
import { useModulesAccess } from '@/shared/hooks/useModuleAccess'
import { PageFrame } from '@/shared/components/PageFrame'
import { NavIcon } from '@/shared/shell/icons'
import { EmptyState, SectionHeader, SkeletonCard } from '@/institution/components/primitives'

const KEYS = [...new Set(SETUP_SECTIONS.map((s) => s.moduleKey))]

export default function InstitutionSetup() {
  const [params] = useSearchParams()
  const access = useModulesAccess(KEYS)
  const { data: bank } = useMyInstitution()
  if (access.isLoading) return <PageFrame><SkeletonCard /></PageFrame>

  const section = SETUP_SECTIONS.find((s) => s.key === params.get('section') && access.allowed[s.moduleKey])
  if (section) return <div key={section.key}>{section.element}</div>

  const groups = visibleNav(SETUP_NAV, access.allowed, bank?.deployment_model)
  return (
    <PageFrame>
      <SectionHeader title="Setup" subtitle="How your bank works on Ficium." />
      {groups.length === 0 && (
        <EmptyState title="Your group has no access to Setup" description="Ask your bank’s administrator for changes." />
      )}
      <div className="md:columns-2 gap-x-12">
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label} className="break-inside-avoid pb-9">
            <h2 className="text-[14px] font-semibold text-ink pb-2 border-b border-line">{g.label}</h2>
            <ul>
              {g.items.map((i) => (
                <li key={i.path} className="border-b border-line last:border-0">
                  <Link to={i.path} className="group flex gap-3.5 py-3.5 -mx-2 px-2 rounded-lg hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
                    <NavIcon name={i.iconKey} className="w-[18px] h-[18px] mt-0.5 shrink-0 text-muted group-hover:text-ficium" />
                    <span>
                      <span className="block text-[14px] font-semibold text-ink group-hover:text-ficium">{i.label}</span>
                      <span className="block text-[13px] text-muted mt-0.5">{i.about}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </PageFrame>
  )
}
