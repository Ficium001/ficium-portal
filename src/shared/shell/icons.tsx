/** The icons a page can use in the menu, by the name its manifest gives. */
import {
  Activity, Building2, ChartColumn, CreditCard, Database, FileCheck, FileText, FlaskConical, FolderCheck, GitBranch, Handshake, KeyRound, LayoutDashboard, ListTodo, ListTree,
  LockKeyhole, MessageSquare, Package, Scale, ScrollText, Send, Settings, ShieldCheck, Store, UserCheck, Users, Webhook, Zap,
  type LucideIcon,
} from 'lucide-react'

export const NAV_ICONS: Record<string, LucideIcon> = {
  Activity, Building2, ChartColumn, CreditCard, Database, FileCheck, FileText, FlaskConical, FolderCheck, GitBranch, Handshake, KeyRound, LayoutDashboard, ListTodo, ListTree,
  LockKeyhole, MessageSquare, Package, Scale, ScrollText, Send, Settings, ShieldCheck, Store, UserCheck, Users, Webhook, Zap,
}

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = NAV_ICONS[name] ?? FileText
  return <Icon className={className} aria-hidden />
}
