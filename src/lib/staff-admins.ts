'use client';

import { api } from './api-client';

/**
 * **A KPM's office staff as its admins** (P19.32-T3; ADR-0291 §4; UI-221 (24 Nov)): *KPM admins* › *Tambah admin* ›
 * *Undang via email*, its *Menunggu* rows with *Kirim ulang* and *Batalkan*, and the link the staff member opens to make
 * their account — four fields, no agent code. An admin made this way is never counted as a member anywhere.
 */

/** One waiting invitation, *Menunggu* on *KPM admins*. Never its link: only the token's hash is kept. */
export interface StaffInvitationView {
  invitationId: string;
  fullName: string;
  email: string;
  /** *Menunggu*, or past its 14 days — *Kirim ulang* revives it. */
  status: 'pending' | 'expired';
  invitedAt: string;
  expiresAt: string;
}

/** What the emailed link opens on, before anybody signs in. */
export interface StaffInviteBanner {
  kpmName: string;
  kpmCode: string;
  fullName: string;
  email: string;
  expiresAt: string;
}

export const listStaffInvitations = () => api<StaffInvitationView[]>('/staff-invitations');

export const inviteStaffAdmin = (body: { fullName: string; email: string }) =>
  api<StaffInvitationView[]>('/staff-invitations', { method: 'POST', body });

export const resendStaffInvitation = (invitationId: string) =>
  api<StaffInvitationView[]>(`/staff-invitations/${encodeURIComponent(invitationId)}/resend`, { method: 'POST' });

export const cancelStaffInvitation = (invitationId: string) =>
  api<StaffInvitationView[]>(`/staff-invitations/${encodeURIComponent(invitationId)}`, { method: 'DELETE' });

export const readStaffInvite = (token: string) =>
  api<StaffInviteBanner>(`/staff-invites/${encodeURIComponent(token)}`);

/** *Buat akun*: the account made and signed in, as registering is (ADR-0245 §3) — the access token to adopt. */
export const acceptStaffInvite = (body: { token: string; fullName: string; password: string }) =>
  api<{ status: 'signed_in'; accessToken: string; expiresIn: number }>('/auth/staff-invite', { method: 'POST', body });
