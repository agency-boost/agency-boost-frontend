'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { DeadLinkCard, InviterCard } from '@/components/join/inviter-card';
import { Button, ButtonLink, Card, ErrorBanner } from '@/components/ui/field';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { previewInvite, redeemInvite, type InvitePreview } from '@/lib/join';
import { acceptInvite, inviteTokenOf, readInviteBanner, type InviteBanner } from '@/lib/invites';
import { signInPathFrom } from '@/lib/return-path';
import { useSession } from '@/lib/session';
import { landingFor } from '@/lib/landing';
import { RoleShell } from '@/components/role-shell';
import { useMessages } from '@/i18n/language-provider';
import { joinMessages } from '@/i18n/messages/join';
import { LinkBranding } from '@/components/branding/link-branding';

/**
 * **Opening a leader's link** (P19.32-T1; ADR-0291 §1, §2; UI-219, UI-220 (24 Nov); the stop motion's section A).
 *
 * **Link-only.** Nobody types a code: there is no field, no *Kode undangan*, no *Use a different code* — a person joins
 * through the link (or its QR, or its WhatsApp share) and nothing else. The link opens, **signed out**, on who invites —
 * photo, NAME with the AB / AAB label, the KPM and its insurer — with *Buat akun & bergabung* (the registration form,
 * which joins the team as the account is made) and *Sudah punya akun? Masuk* (back here, signed in, to join in one step).
 * A link that opens nothing reads *Tautan tidak berlaku · Minta tautan baru ke leader Anda.*, never a code.
 *
 * The prototype validates nothing — any non-empty string resolves to the same hardcoded office and leader
 * (the agent-app prototype at `:8846-8859`). Here the link is read before anything is written, and joining is a separate tap.
 */
export default function JoinPage() {
  return (
    // `useSearchParams` needs a boundary, and the link carries the code in the query string.
    <Suspense fallback={<Waiting />}>
      {/* P19.6-T1 AC-13 (ADR-0218 §9): an invitation's KPM — its logo and colours; AgencyBoost's without one. */}
      <LinkBranding />
      <Join />
    </Suspense>
  );
}

function Waiting() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
      <Skeleton>
        <SkeletonText lines={3} />
      </Skeleton>
    </main>
  );
}

function Join() {
  const params = useSearchParams();
  // A leader's invite to one person (P18.8-T3 AC-4): its own banner, drawn the same way.
  const inviteToken = inviteTokenOf(params);
  if (inviteToken) return <InviteJoin token={inviteToken} />;
  return <LinkJoin code={params.get('code')?.trim() || null} />;
}

/** A refusal that means *the link opens nothing* — `404` or `410` — rather than *not now* (a limit, the network). */
const isDeadLink = (err: ApiError) => err.code === 'NOT_FOUND' || err.code === 'ORG_INVITE_EXPIRED';

/**
 * **A leader's link** (`/join?code=…`; ADR-0236 §1, ADR-0291 §1). Read before anybody signs in. Signed out: the two
 * doors. Signed in with no KPM yet — or waiting in the code's — *Terima dan bergabung* places them at once. Already in a
 * KPM: told so, with the way back.
 */
function LinkJoin({ code }: { code: string | null }) {
  const router = useRouter();
  const { me, loading, reload } = useSession();
  const t = useMessages(joinMessages).link;
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [dead, setDead] = useState(code === null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) return;
    let live = true;
    previewInvite(code)
      .then((read) => { if (live) setPreview(read); })
      .catch((err) => {
        if (!live) return;
        const shown = toDisplayError(err);
        if (isDeadLink(shown)) setDead(true);
        else setError(shown);
      });
    return () => { live = false; };
  }, [code]);

  async function accept() {
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      await redeemInvite(code);
      await reload();
      router.replace('/');
    } catch (err) {
      const shown = toDisplayError(err);
      if (isDeadLink(shown)) setDead(true);
      else setError(shown);
      setBusy(false);
    }
  }

  /*
   * **In an office means active in one** (P19.10-T2 AC-3; ADR-0236 §2). Somebody still waiting — registered to an office,
   * with a request open or none — is placed by a link from that office; one from another office is refused by the server,
   * in words that say so.
   */
  const alreadyIn = me?.membership?.status === 'active';
  const here = code ? `?code=${encodeURIComponent(code)}` : '';

  return (
    <RoleShell title={t.title} allowSignedOut>
      <Card className="mx-auto max-w-md">
        {error && <div className="mb-3"><ErrorBanner {...error} /></div>}
        {dead ? (
          <DeadLinkCard />
        ) : !preview ? (
          !error && <Skeleton label={t.checking}><SkeletonText lines={3} /></Skeleton>
        ) : alreadyIn && me ? (
          <div className="rounded-md border border-hairline bg-base p-3">
            <p className="text-md text-navy">{t.alreadyIn}</p>
            <p className="mt-1 text-sm text-muted">{t.alreadyInLine}</p>
            {/* The way out: somebody who opened a colleague's link by mistake. */}
            <ButtonLink href={landingFor(me)} variant="secondary" className="mt-3">{t.backToWork}</ButtonLink>
          </div>
        ) : (
          <InviterCard
            name={preview.leaderName}
            role={preview.leaderRole}
            levelCode={preview.leaderLevelCode}
            photoUrl={preview.leaderPhotoUrl}
            kpmName={preview.kpmName}
            companyName={preview.companyName}
          >
            {!loading && !me ? (
              <>
                {/* *Buat akun* is the registration form, insurer locked, joining the team as the account is made. */}
                <ButtonLink href={`/register${here}`} className="w-full">{t.create}</ButtonLink>
                <ButtonLink href={signInPathFrom({ pathname: '/join', search: here })} variant="secondary" className="w-full">
                  {t.signIn}
                </ButtonLink>
              </>
            ) : (
              <Button className="w-full" disabled={busy || loading} onClick={() => void accept()}>
                {busy ? t.joining : t.accept}
              </Button>
            )}
          </InviterCard>
        )}
      </Card>
    </RoleShell>
  );
}

/**
 * **A leader's invite, to one person** (`/join?invite=…`; P18.8-T3 AC-4, ADR-0170 §4): the same card. Signed out, *Buat
 * akun & bergabung* registers on the invite, and an invite whose agent code already has an account offers *Masuk* alone;
 * signed in, *Terima dan bergabung*. The server refuses an account the code is not theirs and one already in an office,
 * in its own words.
 */
function InviteJoin({ token }: { token: string }) {
  const router = useRouter();
  const { me, loading, reload } = useSession();
  const [banner, setBanner] = useState<InviteBanner | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [dead, setDead] = useState(false);
  const [busy, setBusy] = useState(false);
  const words = useMessages(joinMessages);
  const t = words.invite;

  useEffect(() => {
    let live = true;
    readInviteBanner(token)
      .then((b) => { if (live) setBanner(b); })
      .catch((err) => {
        if (!live) return;
        const shown = toDisplayError(err);
        if (isDeadLink(shown)) setDead(true);
        else setError(shown);
      });
    return () => { live = false; };
  }, [token]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await acceptInvite(token);
      await reload();
      router.replace('/');
    } catch (err) {
      setError(toDisplayError(err));
      setBusy(false);
    }
  }

  const here = `?invite=${encodeURIComponent(token)}`;
  return (
    <RoleShell title={t.title} allowSignedOut>
      <Card className="mx-auto max-w-md">
        {error && <div className="mb-3"><ErrorBanner {...error} /></div>}
        {dead && <DeadLinkCard />}
        {!banner && !error && !dead && <Skeleton label={t.checking}><SkeletonText lines={3} /></Skeleton>}
        {banner && (
          <InviterCard
            name={banner.leaderName}
            role={banner.leaderRole}
            levelCode={banner.leaderLevelCode}
            photoUrl={banner.leaderPhotoUrl}
            kpmName={banner.kpm.branchName}
            companyName={banner.companyName}
          >
            {!loading && !me ? (
              banner.existingAccount ? (
                <ButtonLink href={signInPathFrom({ pathname: '/join', search: here })} className="w-full">{t.signIn}</ButtonLink>
              ) : (
                <>
                  <ButtonLink href={`/register${here}`} className="w-full">{words.link.create}</ButtonLink>
                  <ButtonLink href={signInPathFrom({ pathname: '/join', search: here })} variant="secondary" className="w-full">
                    {words.link.signIn}
                  </ButtonLink>
                </>
              )
            ) : (
              <Button className="w-full" disabled={busy || loading} onClick={() => void accept()}>
                {busy ? t.accepting : t.accept}
              </Button>
            )}
          </InviterCard>
        )}
      </Card>
    </RoleShell>
  );
}
