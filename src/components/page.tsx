'use client';

import dynamic from 'next/dynamic';
import { useContext, type ReactNode } from 'react';
import type { FlowTitleBack } from '@/components/flow/flow-back';
import { PageHeader } from '@/components/page-header';
import { RequireSession, TitledPageContext } from '@/components/require-session';
import { useTour } from '@/components/tour/tour-state';
import { useOpenedOnce } from '@/lib/use-opened-once';

/**
 * **The tour's guide bar, fetched once a tour runs** (the bundle, 2026-11-30): every page draws `Page`, and the bar, its
 * words, the tour's client and a toast — drawn only during a member's first five minutes — put every page ~2–3 kB
 * heavier. Mounted from the first time the tour is running and ever after, as it was, so *Selesai*'s toast outlives it.
 */
const TourGuideBar = dynamic(() => import('@/components/tour/tour-parts').then((m) => m.TourGuideBar), { ssr: false });

function TourGuide() {
  const running = useTour()?.view?.state === 'running';
  return useOpenedOnce(running) ? <TourGuideBar /> : null;
}

/**
 * A page inside a group layout.
 *
 * Deliberately the **same shape as a shell** — `title`, `subtitle`, `actions`,
 * `permission`, `children` — so moving a page under a layout is a rename and nothing
 * else. Every prop a page already passed still means what it meant; what changes is that
 * the sidebar comes from the layout above rather than from the page itself.
 *
 * `permission` is the **route's** own gate, nested inside the group's. The layout answers
 * *"may you be in this application at all"*; this answers *"may you be on this screen"*,
 * and they are different questions — `/people/admins` needs `kpm_admin:grant`, which no
 * office-wide gate implies.
 */
export function Page({
  title,
  subtitle,
  subtitleOnPhone,
  subtitleOnTablet,
  actions,
  control,
  bell,
  back,
  flow,
  permission,
  children,
}: {
  title?: string;
  /** A sentence; a node where a term in it carries its ⓘ (P18.7-T9 AC-3). */
  subtitle?: ReactNode;
  /** `false`: the sub-line is not drawn below 768px (the client's *Remove*, P18.7-T7 AC-1; `PageHeader`). */
  subtitleOnPhone?: boolean;
  /** `false`: nor from 768 to 1023px (UI V1, UI-004: *subtitle hidden on Mobile + Tablet*; `PageHeader`). */
  subtitleOnTablet?: boolean;
  actions?: ReactNode;
  /**
   * The field shell's title-row control below 1024px (UI V1, UI-004; `PageHeader`): the page's one compact control
   * beside its title — a period pill, a search pill. `actions` then show from 1024px; `null` for none below it.
   */
  control?: ReactNode;
  /** Home's bell on its title row, below 1024px (UI-004; `PageHeader`). */
  bell?: boolean;
  /** ‹ before the title on a phone, to the list this page is one item of (`PageHeader`). */
  back?: { href: string; label: string };
  /** **A flow step's title** (P19.42-T3 AC-2): ‹ at every width, back to where the agent came from (`PageHeader`). */
  flow?: FlowTitleBack;
  permission?: string;
  children: ReactNode;
}) {
  const titledAbove = useContext(TitledPageContext);
  const body = (
    <>
      {title !== undefined && (
        <PageHeader
          title={title}
          subtitle={subtitle}
          subtitleOnPhone={subtitleOnPhone}
          subtitleOnTablet={subtitleOnTablet}
          actions={actions}
          control={control}
          bell={bell}
          back={back}
          flow={flow}
        />
      )}
      {/*
        * P19.36-T2 AC-1 (R10; UI-237 (24 Nov)): the welcome tour's thin navy guide bar, under the title row of the page the
        * tour is on — drawn by the page's own frame, so each step is the real page. Nothing anywhere else, and nothing
        * outside the field application (`TourProvider`).
        */}
      {title !== undefined && !titledAbove && <TourGuide />}
      {/* What is inside is under a title now: a nested page's refusal is a section of this one. */}
      <TitledPageContext.Provider value={titledAbove || title !== undefined}>{children}</TitledPageContext.Provider>
    </>
  );

  // No permission means the layout's gate is the only one, which is the common case: most
  // screens need nothing beyond being in the application they sit in.
  return permission ? <RequireSession permission={permission} title={title}>{body}</RequireSession> : body;
}
