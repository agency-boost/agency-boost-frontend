'use client';

import { HomeScreen } from '@/components/home/home-screen';
import { NotForStaffAdmin } from '@/components/not-for-staff-admin';

/**
 * **`/home`** (UI V1, 2026-10-30, Phase 18.11 T11; UI-100, UI-101; ADR-0180 §10): Home, where every field member lands
 * after signing in and from `/`, and the centre tab of the phone's and the tablet's bar. No gate of its own: the
 * field shell's, as `/summary`'s — the API answers the reader's own (`GET /home`, `personal_summary:read`).
 *
 * **Not a KPM's staff admin's** (OD-600; ADR-0291 §4): an Admin who is not an agent has no day of their own to show —
 * no activity, no points, no streak — and no Home in their menu (OD-509). One who opens it, typed or from a push, is
 * taken to their landing, the KPM Overview, and Home is never read for them (`NotForStaffAdmin`).
 */
export default function HomePage() {
  return (
    <NotForStaffAdmin>
      <HomeScreen />
    </NotForStaffAdmin>
  );
}
