'use client';

import { api } from './api-client';

/** Joining an office: register to one, then ask a leader to take you. */
export interface KpmDirectoryEntry {
  kpmId: string;
  code: string;
  branchName: string;
  /** Needed by somebody asking for an office that does not exist yet. */
  companyId: string;
  companyName: string;
  city: string | null;
}

/** A leader a newcomer may ask (P19.32-T2; ADR-0291 §3): the NAME and the label — never a count of their unit. */
export interface LeaderChoice {
  membershipId: string;
  fullName: string;
  role: 'ab' | 'aab';
  /** The rung's code — the orange label's words. */
  orgLevelCode: string;
  isCurrentLeader: boolean;
  requestSent: boolean;
}

export interface JoinState {
  kpmId: string | null;
  kpmLabel: string | null;
  registeredAt: string | null;
  leaderMembershipId: string | null;
  leaderName: string | null;
  status: 'none' | 'pending' | 'active' | 'removed';
  pendingRequestTo: string | null;
  /** *Menunggu persetujuan <LEADER>* (P19.32-T2; UI-232): whom the open request is to. Optional for an older fixture. */
  pendingRequestToName?: string | null;
}

export const readJoinState = () => api<JoinState>('/join/me');

/**
 * **Cari KPM Anda** (P19.32-T2; ADR-0291 §3; UI-232 (24 Nov)): a search, never the directory — the server answers nothing
 * to nothing typed, and five at most to a letter. Never called with an empty term.
 */
export const searchKpms = (q: string) =>
  api<KpmDirectoryEntry[]>(`/join/kpms?q=${encodeURIComponent(q)}`);

export const registerKpm = (kpmId: string) =>
  api<JoinState>('/join/kpm', { method: 'POST', body: { kpmId } });

/** **Cari leader Anda** (P19.32-T2): inside the reader's own KPM only, five at most, never called with an empty term. */
export const searchLeaders = (q: string) =>
  api<LeaderChoice[]>(`/join/leaders?q=${encodeURIComponent(q)}`);

export const requestLeader = (leaderMembershipId: string) =>
  api<JoinState>('/join/leader-request', { method: 'POST', body: { leaderMembershipId } });

export const cancelLeaderRequest = () =>
  api<JoinState>('/join/leader-request', { method: 'DELETE' });

/**
 * Your own code, in the three forms the prototype shows it: the code, the link, and a QR
 * of the link.
 *
 * One per person, generated with your membership and never reissued (P3.2-T1). The
 * `Invite` type that stood here carried `inviteId`, `label`, `autoApprove`, `maxUses`,
 * `useCount`, `expiresAt`, `revokedAt` and a derived `state` — every one of them a way to
 * bound a credential somebody could mint again. Nobody can.
 */
export interface MyLeaderCode {
  code: string;
  url: string;
}

/**
 * **Who a leader's link is from** (P19.32-T1 AC-1; ADR-0291 §1; UI-219 (24 Nov)): read signed out — the inviter's photo
 * (or initials), NAME with the AB / AAB label, the KPM and its insurer, which *Buat akun* locks the form to.
 */
export interface InvitePreview {
  code: string;
  kpmLabel: string;
  leaderName: string;
  leaderRole: 'ab' | 'aab' | 'agent';
  leaderLevelCode: string;
  leaderPhotoUrl: string | null;
  kpmCode: string;
  kpmName: string;
  companyId: string;
  companyName: string;
}

export const myLeaderCode = () => api<MyLeaderCode>('/join/my-code');

export const previewInvite = (code: string) =>
  api<InvitePreview>(`/join/invite?code=${encodeURIComponent(code)}`);

export const redeemInvite = (code: string) =>
  api<{ kpmId: string; leaderName: string }>('/join/redeem', { method: 'POST', body: { code } });

/** The leader's side: deciding who gets in, and pulling in somebody already here. */
export interface PendingRequest {
  requestId: string;
  membershipId: string;
  fullName: string;
  initials: string;
  email: string;
  agentCode: string;
  role: 'ab' | 'aab' | 'agent';
  requestedAt: string;
  /** Set when somebody above routed this to you instead of deciding it themselves. */
  routedFromName: string | null;
  /** The leader this request names — always you in your own inbox, not in the office queue. */
  leaderMembershipId: string;
  leaderName: string;
}

export interface RoutingChoice {
  membershipId: string;
  fullName: string;
  unitSize: number;
  /** Whose sub-unit this is. The office queue holds rows for many leaders. */
  forLeaderMembershipId: string;
}

export interface UntaggedMember {
  membershipId: string;
  fullName: string;
  initials: string;
  email: string;
  agentCode: string;
  role: 'ab' | 'aab' | 'agent';
}

/**
 * The requests waiting on the reader. `scope: 'mine'` (P19.20-T6 AC-1; ADR-0273 §7): User Management's *Pending Requests*
 * — the reader's own unit, the Owner's and an Admin's too; absent, the office's queue for them.
 */
export const readInbox = (scope?: 'mine') => api<PendingRequest[]>(`/join/requests${scope ? `?scope=${scope}` : ''}`);

/**
 * **How many requests are waiting on the reader** (UI V1, UI-085): the orange count on the *Pending Requests* tab, read
 * on all four User Management screens — the requests `readInbox` lists, counted on the server without their names.
 */
export const readWaitingCount = (scope?: 'mine') => api<{ count: number }>(`/join/requests/count${scope ? `?scope=${scope}` : ''}`);

export const readRoutingChoices = () => api<RoutingChoice[]>('/join/requests/routing');

/**
 * Approve a request: into the leader's unit or `routeToMembershipId`'s, with the day they joined — `joinDate`, an
 * office date (ADR-0169; P18.8-T3 AC-5). Omitted, the server gives them the office's today.
 */
export const approveRequest = (requestId: string, routeToMembershipId?: string, joinDate?: string) =>
  api<PendingRequest[]>(`/join/requests/${requestId}/approve`, {
    method: 'POST',
    body: {
      ...(routeToMembershipId ? { routeToMembershipId } : {}),
      ...(joinDate ? { joinDate } : {}),
    },
  });

export const declineRequest = (requestId: string, reason?: string) =>
  api<PendingRequest[]>(`/join/requests/${requestId}/decline`, {
    method: 'POST',
    body: reason ? { reason } : {},
  });

export const searchUntagged = (q?: string) =>
  api<UntaggedMember[]>(`/join/untagged${q ? `?q=${encodeURIComponent(q)}` : ''}`);

export const tagUntagged = (membershipId: string) =>
  api<UntaggedMember[]>(`/join/untagged/${membershipId}`, { method: 'POST' });

export interface MyKpmRequest {
  requestId: string;
  branchName: string;
  companyName: string;
  status: 'pending' | 'approved' | 'declined';
  requestedAt: string;
  reason: string | null;
  createdKpmId: string | null;
}

/**
 * **The reader's own request, and the company a request is for** (ADR-0191 §1, P19-T2 AC-2): `company` is the one they
 * signed up with — a request is for it, and *Kirim permintaan* needs only the branch name. `null` for an account that
 * signed up with none, whose form asks for one.
 */
export interface MyKpmRequestState {
  request: MyKpmRequest | null;
  company: { companyId: string; name: string } | null;
}

export const readMyKpmRequestState = async (): Promise<MyKpmRequestState> => {
  // Wrapped on the wire: a bare `null` arrives as an empty body, which is
  // indistinguishable from a response that failed to serialise.
  const state = await api<Partial<MyKpmRequestState>>('/join/kpm-request');
  return { request: state.request ?? null, company: state.company ?? null };
};

/** `companyId` only for an account with no company of its own; otherwise the API takes theirs (ADR-0191 §1). */
export const askForKpm = (body: { companyId?: string; branchName: string; note?: string }) =>
  api<MyKpmRequest>('/join/kpm-request', { method: 'POST', body });
