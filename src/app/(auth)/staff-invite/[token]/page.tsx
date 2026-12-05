'use client';

import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import { AUTH_PAGE } from '@/components/auth-page';
import { DeadLinkCard } from '@/components/join/inviter-card';
import { Button, Card, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { authMessages } from '@/i18n/messages/auth';
import { staffInviteMessages } from '@/i18n/messages/staff-invite';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { landingFor } from '@/lib/landing';
import { PASSWORD_MIN_LENGTH } from '@/lib/password';
import { useSession } from '@/lib/session';
import { acceptStaffInvite, readStaffInvite, type StaffInviteBanner } from '@/lib/staff-admins';

/**
 * ***Buat akun admin*** (`/staff-invite/[token]`; P19.32-T3 AC-2; ADR-0291 §4; UI-221 (24 Nov), R2; the stop motion's
 * section C, frame 6): what an office staff member opens from the email *Tambah admin* › *Undang via email* sent.
 *
 * **Four fields**: *Nama lengkap* (the name the owner typed, theirs to correct), *Email* (the invitation's, **locked** —
 * never sent), *Kata sandi* and *Konfirmasi kata sandi*. No insurer, no agent code, no join date, no status: they are
 * the KPM's staff, not an agent. *Buat akun* makes the account an admin of the KPM — in no count of its members — and
 * signs it in, as registering does (ADR-0245 §3), landing on KPM Overview. A link that opens nothing reads *Tautan tidak
 * berlaku · Minta tautan baru ke owner KPM Anda.*, never a code (UI-220). No prototype draws an account page (L-03);
 * this is register's idiom with the stop motion's fields.
 */
export default function StaffInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const { adopt } = useSession();
  const t = useMessages(staffInviteMessages);
  const rules = useMessages(authMessages).password;
  const [banner, setBanner] = useState<StaffInviteBanner | null>(null);
  const [dead, setDead] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    readStaffInvite(token)
      .then((read) => {
        if (!live) return;
        setBanner(read);
        setFullName((f) => f || read.fullName);
      })
      .catch((err) => {
        if (!live) return;
        const shown = toDisplayError(err);
        if (shown.code === 'NOT_FOUND') setDead(true);
        else setError(shown);
      });
    return () => { live = false; };
  }, [token]);

  // The rules the server applies, checked here so the failure is immediate; the server's check remains the real one.
  const tooShort = password.length > 0 && password.length < PASSWORD_MIN_LENGTH;
  const padded = /^\s|\s$/.test(password);
  const mismatch = confirm.length > 0 && confirm !== password;
  const ready = fullName.trim().length > 0 && password.length > 0 && confirm.length > 0 && !tooShort && !padded && !mismatch;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    let leaving = false;
    try {
      const answer = await acceptStaffInvite({ token, fullName: fullName.trim(), password });
      const me = await adopt(answer.accessToken);
      leaving = true;
      router.push(landingFor(me));
    } catch (err) {
      const shown = toDisplayError(err);
      if (shown.code === 'NOT_FOUND') setDead(true);
      else setError(shown);
    } finally {
      if (!leaving) setBusy(false);
    }
  }

  return (
    <main className={AUTH_PAGE}>
      <Card>
        {dead ? (
          <DeadLinkCard line={t.deadLine} />
        ) : !banner ? (
          error ? <ErrorBanner {...error} /> : <Skeleton label={t.checking}><SkeletonText lines={4} /></Skeleton>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-staff-invite="">
            <div>
              <h1 className="font-display text-xl font-bold text-navy">{t.title}</h1>
              <p className="mt-1 text-sm text-muted">{banner.kpmName}</p>
            </div>
            {error && <ErrorBanner {...error} />}
            <Field label={t.fullName} htmlFor="fullName">
              <TextInput id="fullName" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </Field>
            <Field label={t.email} htmlFor="email">
              {/* Locked: the invitation's address — the link came to it. */}
              <TextInput id="email" type="email" value={banner.email} readOnly className="bg-base text-muted" />
            </Field>
            <Field
              label={t.password}
              htmlFor="password"
              hint={rules.hint({ n: PASSWORD_MIN_LENGTH })}
              error={tooShort ? rules.tooShort({ n: PASSWORD_MIN_LENGTH }) : padded ? rules.padded : undefined}
            >
              <PasswordInput
                id="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                invalid={tooShort || padded}
              />
            </Field>
            <Field label={t.confirmPassword} htmlFor="confirmPassword" error={mismatch ? rules.mismatch : undefined}>
              <PasswordInput
                id="confirmPassword"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                invalid={mismatch}
              />
            </Field>
            <Button type="submit" disabled={busy || !ready}>{busy ? t.creating : t.create}</Button>
          </form>
        )}
      </Card>
    </main>
  );
}
