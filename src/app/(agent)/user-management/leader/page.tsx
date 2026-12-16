'use client';

import { useCallback, useEffect, useState } from 'react';
import { Page } from '@/components/page';
import { USER_MANAGEMENT_TITLE, UserManagementTabs } from '@/components/user-management-tabs';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ButtonLink, Card, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { PersonName } from '@/components/people/people-parts';
import { SkeletonCards } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { PhoneTip } from '@/components/ui/phone-tip';
import { REMOVED_ON_PHONE } from '@/components/ui/phone';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { userManagementMessages } from '@/i18n/messages/user-management';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { confirmationMessages } from '@/i18n/messages/confirmations';
import {
  cancelLeaderRequest,
  readJoinState,
  requestLeader,
  searchLeaders,
  type JoinState,
  type LeaderChoice,
} from '@/lib/join';

/**
 * Find Your Leader (the agent-app prototype at `:3517-3564`).
 *
 * Locked until an office is registered, as the prototype locks it — but by state rather
 * than a hidden card, and it says why instead of simply not being there.
 *
 * The leader-code and invite-link route the prototype offers alongside this is P3-T4;
 * its tile is not drawn yet, because a tile that does nothing is worse than one that is
 * absent.
 *
 * Its words are the catalogue's (`user-management.ts`; P18.10-T4) — *Changing leader goes through your office admin.*,
 * the line a reader who has a leader sees in place of the search (ADR-0170 §6), verbatim among them. A leader's name,
 * their rung's badge and the office's label are shown as stored.
 *
 * **UI V1 (2026-10-30, Phase 18.11 T9).** **No invite card for somebody already in an office** (UI-086) — *since
 * P19.10 (ADR-0236 §2), for somebody with a leader only: a member still waiting is placed by a code from their office*:
 * *Gunakan undangan saja* led to `/join`, which refuses anybody with a membership, with a leader or without one
 * (`GET /join/me`'s `kpmId` is the flag; widened from *with a leader* in T16). **One card for one fact** (UI-088): *Saat ini melapor ke* in sentence case over the
 * leader's name, and *Penggantian leader…* as 12px meta inside it — behind ⓘ on a phone; no orange left border. The
 * invite card's *Ketiganya sama saja…* behind ⓘ from 768px, not drawn on a phone (Appendix A). No sub-line below
 * 1024px (UI-087).
 *
 * **P19.32-T2 (ADR-0291 §3; UI-232 (24 Nov); the stop motion's section D).** ***Cari leader Anda* inside the chosen KPM, never
 * a list**: nothing shows until a letter is typed; then at most five leaders — the AB / AAB label and the NAME, never a
 * count of their unit — each with *Minta*. Sent, the search gives way to *Menunggu persetujuan <LEADER>.* and *Batalkan*.
 * **No code card**: invites are link-only (R1), so *Punya kode, tautan, atau QR?* and its *Gunakan undangan saja* — a way
 * to the code field that is gone — are gone too.
 */
export default function FindLeaderPage() {
  const words = useMessages(userManagementMessages);
  const confirmed = useMessages(confirmationMessages);
  const t = words.leader;
  const { me } = useSession();
  const [state, setState] = useState<JoinState | null>(null);
  const [q, setQ] = useState('');
  const [leaders, setLeaders] = useState<LeaderChoice[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast, show } = useToast();

  const refresh = useCallback(async () => {
    const next = await readJoinState();
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    void refresh().catch((err) => setError(toDisplayError(err)));
  }, [refresh]);

  const registered = Boolean(state?.kpmId);
  /** Somebody who already reports to a leader is not offered the search (P18.8-T3 AC-6, ADR-0170 §6). */
  const hasLeader = Boolean(state?.leaderMembershipId);
  /** P19.20-T6 AC-1 (ADR-0273 §7): the KPM Owner is at its top — no leader to find, no code to use. */
  const topOfKpm = Boolean(me?.membership?.isKpmOwner);

  useEffect(() => {
    if (!registered || hasLeader) return;
    // Nothing typed, nothing asked (UI-232): the KPM's leaders are never listed.
    if (!q.trim()) {
      setLeaders(null);
      return;
    }
    void searchLeaders(q.trim())
      .then(setLeaders)
      .catch((err) => {
        setError(toDisplayError(err));
        setLeaders([]);
      });
  }, [q, registered, hasLeader]);

  /**
   * *Send request*, and *Request sent ✓* once the request is in (P18.7-T1 AC-6, ADR-0167 §5; UI-008), whether
   * or not the list read after it answers; the row's own *Request sent* pill follows with the list. A
   * refusal toasts nothing and stays in the banner.
   */
  async function ask(membershipId: string) {
    setBusy(membershipId);
    setError(null);
    try {
      setState(await requestLeader(membershipId));
      show(confirmed.requestSent);
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }

  async function withdraw() {
    setBusy('cancel');
    setError(null);
    try {
      setState(await cancelLeaderRequest());
      if (q.trim()) setLeaders(await searchLeaders(q.trim()));
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Page
      title={USER_MANAGEMENT_TITLE}
      subtitle={t.subtitle}
      subtitleOnPhone={false}
      subtitleOnTablet={false}
    >
      <UserManagementTabs leaderLocked={!registered} />
      {error && <ErrorBanner {...error} />}

      {state === null && (
        <SkeletonCards count={2} label={t.loading} />
      )}

      {state && !registered && (
        <Card>
          <h2 className="font-display text-xl font-bold text-navy">{words.registerFirst}</h2>
          <p className="mt-1 text-md text-muted">{t.registerFirstLine}</p>
          <ButtonLink href="/user-management/kpm" className="mt-4">
            {t.goToRegister}
          </ButtonLink>
        </Card>
      )}

      {/*
        UI-086: not offered to somebody with a leader — `/join` refuses them. *Changed 2026-11-09 (P19.10-T2 AC-3,
        ADR-0236 §2):* offered again to a member **with no leader**, which T16 had taken away because `/join` refused any
        member: a code from their own office now places them, with no approval to wait for.
      */}
      {state && registered && topOfKpm && (
        <Card data-testid="top-of-kpm">
          <p className="font-display text-lg font-bold text-navy">{t.topOfKpm}</p>
        </Card>
      )}

      {state && registered && !topOfKpm && (
        <>
          {hasLeader ? (
            /*
             * **Changing leader is the office's** (P18.8-T3 AC-6, ADR-0170 §6): the search stood here for a reader who
             * already has a leader, and every request they sent was refused. **One card for the one fact** (UI-088): whom
             * they report to as its title, the client's line as 12px meta inside it — behind ⓘ on a phone.
             */
            <Card data-testid="reporting-to">
              <p className="text-sm text-muted">{t.reportingTo}</p>
              <p className="mt-0.5 flex items-center gap-1.5 font-display text-xl font-bold text-navy">
                {state.leaderName}
                <PhoneTip text={t.changingLeader} className="font-normal" />
              </p>
              <p className={cn('mt-1 text-sm text-muted', REMOVED_ON_PHONE)}>{t.changingLeader}</p>
            </Card>
          ) : state.pendingRequestTo ? (
            /* UI-232 (24 Nov), the stop motion's section D, last frame: the wait, by the leader's NAME, and the way back. */
            <Card data-testid="waiting-for-leader">
              <h2 className="font-display text-lg font-bold text-navy">{t.findALeader}</h2>
              <p className="mt-3 rounded-md bg-pill-amber px-3 py-2.5 text-md text-pill-amber-ink">
                {t.waitingFor} <strong className="font-bold uppercase">{state.pendingRequestToName ?? ''}</strong>.
              </p>
              <Button variant="secondary" className="mt-3" disabled={busy !== null} onClick={() => void withdraw()}>
                {busy === 'cancel' ? t.withdrawing : t.withdraw}
              </Button>
            </Card>
          ) : (
          <Card>
            {/*
              * The client's words at every size (P18.7-T7 AC-1, grey text rows 3 and 2): *Cari leader Anda*, and the
              * approval in four words.
              */}
            <h2 className="font-display text-lg font-bold text-navy">{t.findALeader}</h2>
            <p className="mt-1 text-md text-muted">{t.needApprove}</p>

            <Field label={t.searchByName} htmlFor="leader-search" className="mt-3">
              <TextInput
                id="leader-search"
                placeholder={t.nameExample}
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </Field>

            {leaders && leaders.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2">
                {leaders.map((l) => (
                  <li
                    key={l.membershipId}
                    className="flex items-center gap-3 rounded-md border border-hairline p-3"
                  >
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-hover text-md font-bold text-secondary-contrast">
                      {l.fullName
                        .split(/\s+/)
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <PersonName name={l.fullName} role={l.role} rungCode={l.orgLevelCode} className="text-md" />
                    </span>
                    {l.isCurrentLeader ? (
                      <StatusPill status="success" label={t.yourLeader} />
                    ) : (
                      <Button
                        variant="secondary"
                        className="shrink-0"
                        disabled={busy !== null}
                        onClick={() => void ask(l.membershipId)}
                      >
                        {busy === l.membershipId ? t.sending : t.sendRequest}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {leaders?.length === 0 && q.trim() && <EmptyState variant="filtered" title={t.noMatch} />}
          </Card>
          )}
        </>
      )}
      <Toast toast={toast} />
    </Page>
  );
}
