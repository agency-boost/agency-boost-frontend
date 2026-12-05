'use client';

import type { ReactNode } from 'react';
import { AgentShell } from '@/components/agent-shell';
import { TierCelebrationGate } from '@/components/gamification/tier-celebration';
import { TourProvider } from '@/components/tour/tour-context';
import { TenantConfigProvider } from '@/lib/tenant-config-cache';

/**
 * The agent application's chrome, rendered once for every route beneath it.
 *
 * The User Management sub-tabs are **not** here: only four of these routes carry them, so
 * they belong to those four (`UserManagementTabs`) rather than to the shell they happen
 * to share. A layout renders for everything under it, and a strip that appears on half of
 * that is not chrome — it is part of a journey.
 *
 * The office's configuration **is** chrome-shaped, though (P4-T7): Log Activity is the
 * taxonomy, the ratio strip is the definitions, Leads is the pipelines, and an agent moves
 * between them constantly. One read, held here, shared by all of them.
 */
export default function AgentLayout({ children }: { children: ReactNode }) {
  return (
    <TenantConfigProvider>
      {/* P19.36-T2 (R10, UI-237): the welcome tour's state, for Home's popup and strip and each real page's guide bar. */}
      <TourProvider>
        <AgentShell>{children}</AgentShell>
      </TourProvider>
      {/* P19.35-T3 AC-3 (R6, Case 10): the full-screen *TIER BARU*, once per tier, on the next open of the app. */}
      <TierCelebrationGate />
    </TenantConfigProvider>
  );
}
