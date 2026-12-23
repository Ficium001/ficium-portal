/**
 * @page InstitutionUsers
 * @route /team/users
 * @access protected — inst:team
 */

import { locale } from "@/shared/lib/market";
import { useMemo, useState } from "react";
import {
  Plus, Users, Shield, X, Edit2,
  UserX, UserCheck, KeyRound, Mail,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { portalApi } from "@/shared/lib/portalApi";
import { useMyGroup } from '@/shared/hooks/useMyGroup';
import { useInstitutionMembers } from "@/institution/hooks/useInstitutionMembers";
import type { InstitutionUser, PendingAction, ApiError } from "@/institution/types/institution";
import type { InstitutionGroup } from "@/institution/settings/components/GroupsTab";
import {
  SectionHeader, StatusBadge, InlineAlert, Modal, FormField, inputCls, Btn, EmptyState,
} from "@/institution/components/primitives";
import GroupsTab from "@/institution/settings/components/GroupsTab";
import { poll60s } from '@/shared/lib/polling'
import { Link } from "react-router-dom";
import { PageFrame } from "@/shared/components/PageFrame";
import { SectionTabs } from "@/shared/components/SectionTabs";
import { useUrlTab } from "@/shared/lib/useUrlTab";
import { DataList, Sub, optionsFrom } from "@/shared/ui/list/DataList";

// ─── Data hooks ───────────────────────────────────────────────

/** Sign-in state, read live from Keycloak by portal-api. */
export type LoginInfo = {
  available: boolean; exists?: boolean; enabled?: boolean;
  password_set?: boolean; authenticator_set?: boolean; invite_pending?: boolean;
};

export function loginText(l: LoginInfo): string {
  if (!l.available) return "Sign-in details unavailable right now";
  if (!l.password_set) return "Invitation pending: no password set yet";
  return l.authenticator_set ? "Password and authenticator set" : "Password set; authenticator not set up yet";
}

function useInstitutionGroups() {
  return useQuery<InstitutionGroup[]>({
    queryKey: ["institution", "groups"],
    queryFn:  () => portalApi.get("/groups"),
    staleTime: 30_000,
  });
}
function usePendingUserActions() {
  return useQuery<PendingAction[]>({
    queryKey: ["institution", "users", "pending"],
    queryFn:  () => portalApi.get("/members/pending"),
    refetchInterval: poll60s,
    refetchOnWindowFocus: true,
  });
}

// ─── Helpers ──────────────────────────────────────────────────

const RoleBadge = ({ role }: { role: string }) => <span className="inline-block text-[13.5px] text-ink first-letter:uppercase">{role.replace(/_/g, " ")}</span>;


function initials(m: { full_name?: string; email?: string }) {
  return (m.full_name ?? m.email ?? "?")
    .split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
}

// ─── Assign group modal ───────────────────────────────────────

function AssignGroupModal({ member, groups, open, onClose }: {
  member: InstitutionUser | null;
  groups: InstitutionGroup[];
  open: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [groupId, setGroupId] = useState("");
  const [role,    setRole]    = useState("maker");
  const [error,   setError]   = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: (body: object) => portalApi.post("/approvals/submit", body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["institution"] }); onClose(); },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Failed to submit"),
  });

  const handleSubmit = () => {
    if (!groupId) return setError("Select a group.");
    setError(null);
    mut.mutate({
      action_category: "user.assign_group",
      resource_type: "institution_members",
      resource_id: member?.id,
      payload: { member_id: member?.id, custom_group_id: groupId, member_role: role },
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={`Assign group — ${member?.full_name ?? member?.email}`}>
      <div className="space-y-4">
        <FormField label="Group">
          <select value={groupId} onChange={e => setGroupId(e.target.value)} className={inputCls}>
            <option value="">Select group…</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </FormField>
        <FormField label="Role">
          <select value={role} onChange={e => setRole(e.target.value)} className={inputCls}>
            {["maker","checker","analyst","viewer"].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </FormField>
        {error && <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
        <div className="flex gap-2">
          <Btn variant="primary" onClick={handleSubmit} loading={mut.isPending}>Submit for approval</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
        <p className="text-[13px] text-muted">This change enters the maker-checker queue.</p>
      </div>
    </Modal>
  );
}

// ─── Create user modal ────────────────────────────────────────

function CreateUserModal({ groups, open, onClose, onSuccess }: {
  groups: InstitutionGroup[];
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [firstName,  setFirstName]  = useState("");
  const [lastName,   setLastName]   = useState("");
  const [email,      setEmail]      = useState("");
  const [username,   setUsername]   = useState("");
  const [groupId,    setGroupId]    = useState("");
  const [role,       setRole]       = useState("maker");
  const [error,      setError]      = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: (body: object) => portalApi.post("/approvals/submit", body),
    onSuccess: () => {
      setFirstName(""); setLastName(""); setEmail(""); setUsername(""); setGroupId(""); setRole("maker");
      onSuccess(); onClose();
    },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Submission failed"),
  });

  return (
    <Modal open={open} onClose={onClose} title="Create team member">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="First name">
            <input value={firstName} onChange={e => setFirstName(e.target.value)} className={inputCls} placeholder="Jane" />
          </FormField>
          <FormField label="Last name">
            <input value={lastName} onChange={e => setLastName(e.target.value)} className={inputCls} placeholder="Smith" />
          </FormField>
        </div>
        <FormField label="Email">
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" className={inputCls} placeholder="jane@mcb.mu" />
        </FormField>
        <FormField label="Username">
          <input value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s+/g, "_"))} className={inputCls} placeholder="jane_smith" />
          <p className="text-[13px] text-muted mt-1">Used to log in to the portal</p>
        </FormField>
        <FormField label="Group">
          <select value={groupId} onChange={e => setGroupId(e.target.value)} className={inputCls}>
            <option value="">Select group…</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </FormField>
        <FormField label="Role">
          <select value={role} onChange={e => setRole(e.target.value)} className={inputCls}>
            {["maker","checker","analyst","viewer"].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </FormField>
        {error && <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
        <div className="flex gap-2">
          <Btn
            variant="primary"
            loading={mut.isPending}
            onClick={() => {
              if (!firstName || !email || !username || !groupId) return setError("First name, email, username and group are required.");
              setError(null);
              mut.mutate({
                action_category: "user.create",
                resource_type: "institution_members",
                payload: { first_name: firstName, last_name: lastName, email, username, custom_group_id: groupId, member_role: role },
              });
            }}
          >
            Submit for approval
          </Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
        <p className="text-[13px] text-muted">New users require maker-checker approval before they can log in.</p>
      </div>
    </Modal>
  );
}

// ─── User detail drawer ───────────────────────────────────────

type MemberExt = InstitutionUser & {
  active?: boolean;
  auth_active?: boolean;
  member_role?: string;
  custom_group_id?: string;
};

function UserDrawer({
  member, groupMap, isAdmin, onClose, onRefresh,
}: {
  member: MemberExt;
  groupMap: Map<string, InstitutionGroup>;
  isAdmin: boolean;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [editName,  setEditName]  = useState(false);
  const [fullName,  setFullName]  = useState(member.full_name ?? "");
  const [editEmail, setEditEmail] = useState(false);
  const [email,     setEmail]     = useState(member.email ?? "");
  const [editRole,  setEditRole]  = useState(false);
  const [memberRole, setMemberRole] = useState(member.member_role ?? "maker");
  const [editGroup, setEditGroup] = useState(false);
  const [newGroupId, setNewGroupId] = useState(member.custom_group_id ?? "");
  const [error,     setError]     = useState<string | null>(null);
  const [flash,     setFlash]     = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"deactivate" | "reactivate" | null>(null);

  const assignGroupMut = useMutation({
    mutationFn: (body: object) => portalApi.post("/approvals/submit", body),
    onSuccess: () => { setEditGroup(false); setFlash("Group change submitted for approval."); onRefresh(); },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Failed to submit"),
  });

  const isActive = member.active !== false;

  const updateMut = useMutation({
    mutationFn: (body: object) => portalApi.post("/approvals/submit", body),
    onSuccess: () => { setEditName(false); setEditEmail(false); setEditRole(false); setFlash("Change submitted for approval."); onRefresh(); },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Submission failed"),
  });

  const deactivateMut = useMutation({
    mutationFn: () => portalApi.post("/approvals/submit", {
      action_category: "user.deactivate", resource_type: "institution_members", resource_id: member.id,
      payload: { member_id: member.id, email: member.email },
    }),
    onSuccess: () => { setConfirming(null); setFlash("Deactivation submitted for approval."); onRefresh(); },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Failed"),
  });

  const reactivateMut = useMutation({
    mutationFn: () => portalApi.post("/approvals/submit", {
      action_category: "user.reactivate", resource_type: "institution_members", resource_id: member.id,
      payload: { member_id: member.id, email: member.email },
    }),
    onSuccess: () => { setConfirming(null); setFlash("Reactivation submitted for approval."); onRefresh(); },
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Failed"),
  });

  const { data: detail } = useQuery<{ login?: LoginInfo }>({
    queryKey: ["member-detail", member.id],
    queryFn: () => portalApi.get(`/members/${member.id}`),
  });
  const login = detail?.login;
  const canResend = isActive && login?.available === true && login.password_set === false;

  const resendMut = useMutation({
    // Not four-eyes: the person was already approved, and the link goes only to
    // their approved email. portal-api limits it to once per 10 minutes.
    mutationFn: () => portalApi.post<{ message: string }>(`/members/${member.id}/resend-invite`, {}),
    onSuccess: (r) => setFlash(r.message),
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "The invitation was not sent"),
  });

  const resetPwMut = useMutation({
    // Four-eyes (platform-locked). On approval the user gets a reset email
    // (Keycloak); nobody sees a password.
    mutationFn: () => portalApi.post(`/members/${member.id}/reset-password`, {}),
    onSuccess: () => setFlash(
      "Password reset sent for approval. Once approved, the user is signed out and reset instructions follow."),
    onError: (e: ApiError) => setError(e?.detail ?? e?.message ?? "Failed"),
  });

  const group = member.custom_group_id ? groupMap.get(member.custom_group_id) : null;

  return (
    <>
      <div className="fixed inset-0 bg-ink/20 z-40" onClick={onClose} />
      <aside className="fixed right-0 top-0 h-full w-[380px] bg-white shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-line flex items-center gap-4">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-[14px] font-bold shrink-0 ${isActive ? "bg-ficium/10 text-ficium" : "bg-ink/8 text-muted"}`}>
            {initials(member)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display font-bold text-[16px] text-ink truncate">{member.full_name || member.email}</div>
            <div className="text-[13px] text-muted truncate">{member.email}</div>
          </div>
          <button onClick={onClose} className="text-muted hover:text-ink transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

          {flash && <InlineAlert variant="success" onDismiss={() => setFlash(null)}>{flash}</InlineAlert>}
          {error && <InlineAlert variant="error" onDismiss={() => setError(null)}>{error}</InlineAlert>}

          {/* Status */}
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-muted">Status</span>
            <StatusBadge status={isActive ? "active" : "inactive"} />
          </div>
          {login && (
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-muted">Sign-in</span>
              <span className="text-[13px] text-ink">{loginText(login)}</span>
            </div>
          )}

          {/* Name */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[13px] font-semibold text-muted">Full name</span>
              {isAdmin && !member.is_primary_admin && (
                <button onClick={() => setEditName(!editName)} className="text-[13px] text-ficium font-semibold flex items-center gap-1">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            {editName ? (
              <div className="space-y-2">
                <input value={fullName} onChange={e => setFullName(e.target.value)} className={`${inputCls} w-full`} />
                <div className="flex gap-2">
                  <Btn size="sm" variant="primary" loading={updateMut.isPending} onClick={() => updateMut.mutate({
                    action_category: "user.update", resource_type: "institution_members", resource_id: member.id,
                    payload: { member_id: member.id, field: "full_name", value: fullName },
                  })}>Submit for approval</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setEditName(false)}>Cancel</Btn>
                </div>
                <p className="text-[13px] text-muted">Requires checker approval.</p>
              </div>
            ) : (
              <p className="text-[13px] text-ink font-medium">{member.full_name || "—"}</p>
            )}
          </div>

          {/* Email */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[13px] font-semibold text-muted">Email</span>
              {isAdmin && !member.is_primary_admin && (
                <button onClick={() => setEditEmail(!editEmail)} className="text-[13px] text-ficium font-semibold flex items-center gap-1">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            {editEmail ? (
              <div className="space-y-2">
                <input value={email} onChange={e => setEmail(e.target.value)} type="email" className={`${inputCls} w-full`} />
                <div className="flex gap-2">
                  <Btn size="sm" variant="primary" loading={updateMut.isPending} onClick={() => updateMut.mutate({
                    action_category: "user.update", resource_type: "institution_members", resource_id: member.id,
                    payload: { member_id: member.id, field: "email", value: email },
                  })}>Submit for approval</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => { setEditEmail(false); setEmail(member.email ?? ""); }}>Cancel</Btn>
                </div>
                <p className="text-[13px] text-muted">Email changes affect login — requires checker approval.</p>
              </div>
            ) : (
              <p className="text-[13px] text-ink font-medium">{member.email || "—"}</p>
            )}
          </div>

          {/* Role */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[13px] font-semibold text-muted">Role</span>
              {isAdmin && !member.is_primary_admin && (
                <button onClick={() => setEditRole(!editRole)} className="text-[13px] text-ficium font-semibold flex items-center gap-1">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            {editRole ? (
              <div className="space-y-2">
                <select value={memberRole} onChange={e => setMemberRole(e.target.value)} className={`${inputCls} w-full`}>
                  {["maker","checker","analyst","viewer"].map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <div className="flex gap-2">
                  <Btn size="sm" variant="primary" loading={updateMut.isPending} onClick={() => updateMut.mutate({
                    action_category: "user.update", resource_type: "institution_members", resource_id: member.id,
                    payload: { member_id: member.id, field: "member_role", value: memberRole },
                  })}>Submit for approval</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setEditRole(false)}>Cancel</Btn>
                </div>
                <p className="text-[13px] text-muted">Requires checker approval.</p>
              </div>
            ) : (
              <RoleBadge role={member.member_role ?? member.role ?? "viewer"} />
            )}
          </div>

          {/* Group */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[13px] font-semibold text-muted">Group</span>
              {isAdmin && !member.is_primary_admin && (
                <button onClick={() => setEditGroup(v => !v)} className="text-[13px] text-ficium font-semibold flex items-center gap-1">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            {editGroup ? (
              <div className="space-y-2">
                <select value={newGroupId} onChange={e => setNewGroupId(e.target.value)} className={inputCls}>
                  <option value="">Select group…</option>
                  {Array.from(groupMap.values()).map(g => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <Btn size="sm" variant="primary" loading={assignGroupMut.isPending}
                    onClick={() => {
                      if (!newGroupId) return;
                      assignGroupMut.mutate({ member_id: member.id, custom_group_id: newGroupId, member_role: member.member_role ?? "maker" });
                    }}
                  >
                    Submit for approval
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setEditGroup(false)}>Cancel</Btn>
                </div>
                <p className="text-[13px] text-muted">Group changes require checker approval.</p>
              </div>
            ) : group ? (
              <div className="flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-ficium" />
                <span className="text-[13px] font-medium text-ink">{group.label}</span>
              </div>
            ) : (
              <span className="text-[13px] text-muted italic">Unassigned</span>
            )}
          </div>

          {/* Member since */}
          <div>
            <span className="text-[13px] font-semibold text-muted block mb-1">Member since</span>
            <p className="text-[13px] text-ink">{new Date(member.created_at).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}</p>
          </div>

          {/* Admin actions */}
          {isAdmin && !member.is_primary_admin && (
            <div className="pt-2 border-t border-line space-y-2">
              <p className="text-[13px] font-bold text-muted mb-3">Admin actions</p>

              {/* Re-send invitation (Keycloak, never activated) */}
              {canResend && (
                <button
                  onClick={() => resendMut.mutate()}
                  disabled={resendMut.isPending}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-line hover:border-ficium hover:text-ficium text-ink transition-all text-left group"
                >
                  <Mail className="w-4 h-4 text-muted group-hover:text-ficium transition-colors" />
                  <span className="text-[13px] font-semibold">{resendMut.isPending ? "Sending…" : "Re-send invitation"}</span>
                </button>
              )}

              {/* Reset password */}
              <button
                onClick={() => resetPwMut.mutate()}
                disabled={resetPwMut.isPending}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-line hover:border-ficium hover:text-ficium text-ink transition-all text-left group"
              >
                <KeyRound className="w-4 h-4 text-muted group-hover:text-ficium transition-colors" />
                <span className="text-[13px] font-semibold">{resetPwMut.isPending ? "Sending…" : "Reset password"}</span>
              </button>

              {/* Deactivate / Reactivate */}
              {confirming === "deactivate" ? (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3">
                  <p className="text-[13px] text-red-700 font-semibold">Deactivate {member.full_name ?? member.email}?</p>
                  <p className="text-[13px] text-red-600">This will be submitted for checker approval before taking effect.</p>
                  <div className="flex gap-2">
                    <Btn variant="danger" size="sm" loading={deactivateMut.isPending} onClick={() => deactivateMut.mutate()}>Submit for approval</Btn>
                    <Btn variant="ghost" size="sm" onClick={() => setConfirming(null)}>Cancel</Btn>
                  </div>
                </div>
              ) : confirming === "reactivate" ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <p className="text-[13px] text-emerald-700 font-semibold">Reactivate {member.full_name ?? member.email}?</p>
                  <p className="text-[13px] text-emerald-600">This will be submitted for checker approval before taking effect.</p>
                  <div className="flex gap-2">
                    <Btn variant="primary" size="sm" loading={reactivateMut.isPending} onClick={() => reactivateMut.mutate()}>Submit for approval</Btn>
                    <Btn variant="ghost" size="sm" onClick={() => setConfirming(null)}>Cancel</Btn>
                  </div>
                </div>
              ) : isActive ? (
                <button
                  onClick={() => setConfirming("deactivate")}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-red-200 hover:bg-red-50 text-red-600 transition-all text-left group"
                >
                  <UserX className="w-4 h-4" />
                  <span className="text-[13px] font-semibold">Deactivate user</span>
                </button>
              ) : (
                <button
                  onClick={() => setConfirming("reactivate")}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-emerald-200 hover:bg-emerald-50 text-emerald-700 transition-all text-left group"
                >
                  <UserCheck className="w-4 h-4" />
                  <span className="text-[13px] font-semibold">Reactivate user</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────

export default function InstitutionUsers() {
  const qc = useQueryClient();
  const { data: myGroup }                  = useMyGroup();
  const { data: members = [], isLoading }  = useInstitutionMembers();
  const { data: groups  = [] }             = useInstitutionGroups();
  const { data: pending = [] }             = usePendingUserActions();

  const isAdmin = !!(myGroup?.module_permissions?.includes("inst:team") &&
    (myGroup?.label?.toLowerCase().includes("admin") || myGroup?.slug?.includes("admin")));

  const [activeTab, setActiveTab] = useUrlTab(["users", "groups"] as const);
  const [showCreate,   setShowCreate]   = useState(false);
  const [assignTarget, setAssignTarget] = useState<InstitutionUser | null>(null);
  const [drawerMember, setDrawerMember] = useState<MemberExt | null>(null);
  const [flash,        setFlash]        = useState<string | null>(null);
  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const pendingByMember = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of pending) {
      const mid = (a.payload as Record<string, unknown>)?.member_id as string | undefined;
      if (mid) map.set(mid, a.action_category);
    }
    return map;
  }, [pending]);

  const pendingCreates = pending.filter((a) => a.action_category === "user.create");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["institution", "members"] });
    qc.invalidateQueries({ queryKey: ["institution", "users", "pending"] });
  };

  const people = members as MemberExt[];
  const groupOf = (m: MemberExt) => (m.custom_group_id ? groupMap.get(m.custom_group_id)?.label : undefined);
  const nameOf = (m: MemberExt) => m.full_name || m.email || "—";

  return (
    <PageFrame>
      <SectionHeader title="Team and groups" subtitle="Who can use the portal, and what each group may open. Every change needs a second person."
        actions={isAdmin && activeTab === "users" && groups.length > 0 && <Btn icon={Plus} onClick={() => setShowCreate(true)}>Add a person</Btn>} />

      {flash && <div className="mb-4"><InlineAlert variant="success" onDismiss={() => setFlash(null)}>{flash}</InlineAlert></div>}

      <SectionTabs idPrefix="team" label="Team and groups" active={activeTab} onChange={setActiveTab}
        tabs={[{ key: "users", label: "People", badge: people.filter((m) => m.active !== false).length || undefined }, { key: "groups", label: "Groups", badge: groups.length || undefined }]} />
      <div role="tabpanel" id={`team-panel-${activeTab}`} aria-labelledby={`team-tab-${activeTab}`} className="mt-5">
        {activeTab === "groups" ? <GroupsTab isAdmin={isAdmin} /> : <>
          {pendingCreates.length > 0 && (
            <div className="mb-4"><InlineAlert variant="warning">
              {pendingCreates.length} new {pendingCreates.length === 1 ? "person is" : "people are"} waiting for a second approver.{" "}
              <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link>
            </InlineAlert></div>
          )}
          {isAdmin && !isLoading && groups.length === 0 && <div className="mb-4"><InlineAlert variant="info">Create a group first: it decides what a person can open.</InlineAlert></div>}
          <DataList id="team" label="People" items={people} loading={isLoading} rowKey={(m) => m.id} onOpen={setDrawerMember} quiet={(m) => m.active === false}
            initialSort={{ key: "name", dir: "asc" }} search={(m) => `${m.full_name ?? ""} ${m.email ?? ""} ${groupOf(m) ?? ""}`} searchHint="Search name, email or group"
            filters={[
              { key: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }], test: (m, v) => (m.active !== false) === (v === "active") },
              { key: "group", label: "Group", options: [...groups.map((g) => ({ value: g.id, label: g.label })), { value: "none", label: "No group" }], test: (m, v) => (v === "none" ? !m.custom_group_id : m.custom_group_id === v) },
              { key: "role", label: "Role", options: optionsFrom(people, (m) => m.member_role ?? m.role, (v) => v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())), test: (m, v) => (m.member_role ?? m.role) === v },
            ]}
            columns={[
              { key: "name", label: "Person", sort: nameOf, cell: (m) => <>{nameOf(m)}<Sub>{[m.full_name ? m.email : null, m.is_primary_admin ? "primary administrator" : null].filter(Boolean).join(", ")}</Sub></> },
              { key: "group", label: "Group", sort: groupOf, cell: (m) => <>{groupOf(m) ?? <span className="text-amber-800">No group</span>}{pendingByMember.get(m.id) === "user.assign_group" && <Sub>Change waiting</Sub>}</> },
              { key: "role", label: "Role", sort: (m) => m.member_role ?? m.role, cell: (m) => <RoleBadge role={m.member_role ?? m.role ?? "viewer"} /> },
              { key: "status", label: "Status", sort: (m) => (m.active === false ? 1 : 0), cell: (m) => <StatusBadge status={m.active === false ? "inactive" : "active"} /> },
              { key: "since", label: "Since", sort: (m) => m.created_at, cell: (m) => new Date(m.created_at).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) },
            ]}
            empty={<EmptyState icon={Users} title="Nobody here yet" description={isAdmin ? "Add the first person. They get an email to set their password." : "Your administrator hasn't added anyone yet."} />} />
        </>}
      </div>

      {/* Modals + drawer — always rendered so state persists across tab switch */}
      <CreateUserModal
        groups={groups}
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSuccess={() => { invalidate(); setFlash("User submitted for approval — checker must approve before they can log in."); }}
      />
      <AssignGroupModal
        member={assignTarget}
        groups={groups}
        open={!!assignTarget}
        onClose={() => setAssignTarget(null)}
      />

      {drawerMember && (
        <UserDrawer
          member={drawerMember}
          groupMap={groupMap}
          isAdmin={isAdmin}
          onClose={() => setDrawerMember(null)}
          onRefresh={() => { invalidate(); setDrawerMember(null); }}
        />
      )}
    </PageFrame>
  );
}
