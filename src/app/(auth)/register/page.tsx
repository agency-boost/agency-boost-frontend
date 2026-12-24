'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, toDisplayError, type ApiError } from '@/lib/api-client';
import { inviteTokenOf, readInviteBanner, type InviteBanner } from '@/lib/invites';
import { previewInvite, type InvitePreview } from '@/lib/join';
import { DeadLinkCard } from '@/components/join/inviter-card';
import { LineIcon } from '@/components/ui/line-icon';
import { landingFor } from '@/lib/landing';
import { useSession } from '@/lib/session';
import { signInPathFrom } from '@/lib/return-path';
import { listInsurers, type Insurer } from '@/lib/companies';
import { genderLabels, workStatusLabels, type Gender, type WorkStatus } from '@/lib/personal';
import { PASSWORD_MIN_LENGTH } from '@/lib/password';
import { useLanguage, useMessages } from '@/i18n/language-provider';
import { authMessages } from '@/i18n/messages/auth';
import { AUTH_PAGE } from '@/components/auth-page';
import { DateField } from '@/components/ui/date-field';
import { CodeIssuedField } from '@/components/personal-fields';
import { codeIssuedLate } from '@/lib/joining';
import { codeIssuedMessages } from '@/i18n/messages/code-issued';
import { dayInZone, OFFICE_TIME_ZONE } from '@/lib/format';
import { Button, ButtonLink, Card, ErrorBanner, Field, Select, TextInput } from '@/components/ui/field';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { PasswordInput } from '@/components/ui/password-input';
import { REMOVED_ON_PHONE } from '@/components/ui/phone';
import { cn } from '@/lib/cn';
import { heldBecause } from '@/lib/disabled-reason';
import { PublicTitle } from '@/components/public-title';
import { LinkBranding } from '@/components/branding/link-branding';

/**
 * Self-signup.
 *
 * Creating an account and joining an office are separate steps, deliberately: an office
 * is a commercial relationship, and only a Super Admin creates one (ADR-0005). What this
 * screen produces is a verified person with no membership — the valid "new agent" state
 * — who then joins through one of the four onboarding paths.
 *
 * **The insurer and the agent code are asked for here, not later** (ADR-0017). The code
 * is the one the insurer issued, and it identifies the person the way their email does —
 * so it belongs to the account, and the account exists before any office admits them.
 * `GET /companies` is the one company question a visitor may ask without a token.
 *
 * **And what a person records** (ADR-0158, P18.5-T4): their date of birth, the month they joined the
 * insurer — the label names it, *Joined Prudential*, once one is chosen — whether they work full-time
 * or part-time, and their gender. All four required. Whether the birth date is 18 years ago and the
 * month not still to come is the server's to say, and its sentence is shown under the field it names.
 *
 * **_Buat akun_ signs you in** (P19.12-T2 AC-3; ADR-0245 §3; the client's message of 11 November 2026, item 6): the
 * answer carries the session — its refresh cookie set, its access token taken up here as signing in takes login's — and
 * the page goes where signing in would land (`landingFor`): a person in no KPM to find one, somebody who joined on an
 * invite or a leader's code to Home. The verification email is still sent, and optional (ADR-0190 §4). An address that
 * already had an account is signed in to nothing, and reads a neutral screen with *Masuk* and *Lupa kata sandi?*.
 */

/** What `POST /auth/register` answers (ADR-0245 §3): a session for an account made, or nothing for one that existed. */
interface RegisterAnswer {
  status: 'signed_in' | 'verification_sent';
  accessToken?: string;
}

/** The four `POST /auth/register` refuses by name (`details.field`), shown under their own field. */
const PERSONAL_FIELDS = ['dateOfBirth', 'codeIssuedOn', 'workStatus', 'gender'] as const;
type PersonalField = (typeof PERSONAL_FIELDS)[number];

export default function RegisterPage() {
  return (
    // `useSearchParams` needs a boundary: an invite's link carries its token in the query string.
    <Suspense fallback={<main className={AUTH_PAGE}><Skeleton><SkeletonText lines={4} /></Skeleton></main>}>
      <Register />
    </Suspense>
  );
}

/**
 * **Registering from a leader's link or invite** (P19.32-T1 AC-2; ADR-0291 §1; UI-219 (24 Nov), R1; the stop motion's
 * section A, frames 4–5): **exactly the ordinary form** — the same ten fields — under a green strip *✓ Tim <LEADER> ·
 * <KPM>*, with *Perusahaan asuransi* **locked** to the KPM's insurer. The account joins that leader's team **as it is made**
 * (ADR-0236 §1, ADR-0170 §3), so the person never opens the link again. *Register KPM* and *Find Your Leader* never come.
 *
 * - **A leader's link** (`?code=…`): who holds it is read signed out since ADR-0291 §1 (`GET /join/invite`), so the strip
 *   names the leader; the server takes the code's office's insurer whatever arrives.
 * - **A leader's invite to one person** (`?invite=…`): the insurer and the agent code come from the invite, read-only;
 *   the name is filled in and the person's to correct. The join date is the invite's, kept by the server and no longer a
 *   field — the form is the ordinary one.
 *
 * A link that opens nothing reads *Tautan tidak berlaku · Minta tautan baru ke leader Anda.*, never a code (UI-220). An
 * invite's token wins over a code: it names its own leader.
 */
function Register() {
  const params = useSearchParams();
  const token = inviteTokenOf(params);
  const leaderCode = token ? null : (params.get('code')?.trim() || null);
  // The personal details' labels in the reader's language (`lib/personal.ts`, P18.10-T4).
  const language = useLanguage();
  const genders = genderLabels(language);
  const workStatuses = workStatusLabels(language);
  const all = useMessages(authMessages);
  const t = all.register;
  const { adopt } = useSession();
  const router = useRouter();
  const rules = all.password;
  const [invite, setInvite] = useState<InviteBanner | null>(null);
  const [inviteError, setInviteError] = useState<ApiError | null>(null);
  /** A leader's link, read signed out (ADR-0291 §1): whose team, the KPM, the insurer the form is locked to. */
  const [link, setLink] = useState<InvitePreview | null>(null);
  /** The link or the invite opens nothing — `404` or `410`: *Tautan tidak berlaku*. */
  const [dead, setDead] = useState(false);
  const codeWords = useMessages(codeIssuedMessages);
  const [today] = useState(() => dayInZone(OFFICE_TIME_ZONE, new Date()));
  const [form, setForm] = useState({
    fullName: '', email: '', password: '', confirmPassword: '', companyId: '', agentCode: '',
    dateOfBirth: '', codeIssuedOn: '', workStatus: '' as WorkStatus | '', gender: '' as Gender | '',
  });
  const [insurers, setInsurers] = useState<Insurer[] | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let live = true;
    readInviteBanner(token)
      .then((banner) => {
        if (!live) return;
        setInvite(banner);
        // Filled in from the invite: the insurer and the code are held to it; the name and the code's day are theirs to
        // correct (owner, 24 Dec 2026: the FLC upload still has the last word on the day).
        setForm((f) => ({
          ...f, fullName: f.fullName || banner.fullName, companyId: banner.companyId, agentCode: banner.agentCode,
          codeIssuedOn: f.codeIssuedOn || banner.codeIssuedOn || '',
        }));
      })
      .catch((err) => {
        if (!live) return;
        const shown = toDisplayError(err);
        if (isDeadLink(shown)) setDead(true);
        else setInviteError(shown);
      });
    return () => { live = false; };
  }, [token]);

  useEffect(() => {
    setError(null);
    if (!leaderCode) return;
    let live = true;
    previewInvite(leaderCode)
      .then((read) => {
        if (!live) return;
        setLink(read);
        // Locked to the KPM's insurer: the server takes it whatever arrives, and the form shows it.
        setForm((f) => ({ ...f, companyId: read.companyId }));
      })
      .catch((err) => {
        if (!live) return;
        const shown = toDisplayError(err);
        if (isDeadLink(shown)) setDead(true);
        else setError(shown);
      });
    return () => { live = false; };
  }, [leaderCode]);

  useEffect(() => {
    let live = true;
    // No preselection. Choosing the wrong insurer is not recoverable from this screen —
    // the code is unique inside one of them — so the list opens on nothing chosen.
    listInsurers()
      .then((rows) => { if (live) setInsurers(rows); })
      .catch((err) => { if (live) { setInsurers([]); setError(toDisplayError(err)); } });
    return () => { live = false; };
  }, []);

  // The same three rules the server applies, checked here so the failure is immediate
  // rather than a round trip. The server check remains the real one.
  const tooShort = form.password.length > 0 && form.password.length < PASSWORD_MIN_LENGTH;
  const padded = /^\s|\s$/.test(form.password);
  // Only once they have started the second box: complaining that an empty field does not
  // match the one above it is telling somebody off for not having finished typing.
  const mismatch = form.confirmPassword.length > 0 && form.confirmPassword !== form.password;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  // A refusal that names one of the four is said under that field, not over the form.
  const refusedField = PERSONAL_FIELDS.find((f) => f === error?.details?.field) as PersonalField | undefined;
  const fieldError = (f: PersonalField) => (refusedField === f ? error?.message : undefined);

  /*
   * **What *Create account* waits for, said under it** (P18.7-T7 AC-3; UI-030): the fields still empty, by their
   * labels and in the form's order, or — once none is — that the password is wrong, which its own field says.
   */
  const missing = [
    [!form.fullName.trim(), t.fullName],
    [!form.dateOfBirth, t.dateOfBirth],
    [!form.gender, t.gender],
    [!form.companyId, t.insurer],
    [!form.agentCode.trim(), t.agentCode],
    [!form.codeIssuedOn, codeWords.label],
    [!form.workStatus, t.status],
    [!form.email.trim(), t.email],
    [!form.password, t.password],
    [!form.confirmPassword, t.confirmPassword],
  ].filter(([empty]) => empty).map(([, label]) => label as string);
  const passwordWrong = tooShort || padded || mismatch;
  // A code day after today is refused by the server; the field says so, and the button waits for it (as the add forms do).
  const codeWrong = codeIssuedLate(form.codeIssuedOn, today);
  const held = !busy && (missing.length > 0 || passwordWrong || codeWrong);
  const heldWhy = held ? heldBecause({ missing, fix: passwordWrong ? t.fixPassword : codeWrong ? codeWords.future : null }, language) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    let leaving = false;
    try {
      // The confirmation never leaves the screen. `RegisterDto` has no field for it, and
      // global validation rejects an unknown one — so sending the whole form object would
      // turn a correctly filled form into a 400.
      const { confirmPassword: _confirm, ...body } = form;
      const answer = await api<RegisterAnswer>('/auth/register', {
        method: 'POST',
        body: invite && token ? { ...body, inviteToken: token } : leaderCode ? { ...body, leaderCode } : body,
      });
      // An account made here is signed in (ADR-0245 §3): its session taken up, and on to where signing in lands.
      const signedIn = answer?.status === 'signed_in' && answer.accessToken ? await adopt(answer.accessToken) : null;
      if (signedIn) {
        leaving = true;
        router.push(landingFor(signedIn));
        return;
      }
      setDone(true);
    } catch (err) {
      const shown = toDisplayError(err);
      // A link that stopped working between reading it and sending the form: said as a dead link, never a code.
      if ((leaderCode || token) && isDeadLink(shown)) setDead(true);
      else setError(shown);
    } finally {
      // Still busy while the page leaves, so the form is never offered twice.
      if (!leaving) setBusy(false);
    }
  }

  // An account that exists signs in and comes back to the invite, or to the code's page, to join from there.
  const signIn = token
    ? signInPathFrom({ pathname: '/join', search: `?invite=${encodeURIComponent(token)}` })
    : leaderCode
      ? signInPathFrom({ pathname: '/join', search: `?code=${encodeURIComponent(leaderCode)}` })
      : '/login';

  if (dead || (token && !invite)) {
    return (
      <main className={AUTH_PAGE}>
        {/* P19.6-T1 AC-13 (ADR-0218 §9): the link's KPM, `?kpm=` or the invitation's. */}
        <LinkBranding />
        <PublicTitle>
          <h1 className="mb-6 font-display text-3xl font-bold text-navy">{t.title}</h1>
        </PublicTitle>
        <Card>
          {dead ? (
            // UI-220 (24 Nov): the plain words, and the two ways on — signing in, or an account made without the link.
            <DeadLinkCard>
              <ButtonLink href="/login" variant="secondary" className="w-full">{t.signIn}</ButtonLink>
              <ButtonLink href="/register" variant="secondary" className="w-full">{t.invite.withoutInvite}</ButtonLink>
            </DeadLinkCard>
          ) : inviteError ? (
            <ErrorBanner {...inviteError} />
          ) : (
            <Skeleton label={t.invite.checking}><SkeletonText lines={4} /></Skeleton>
          )}
        </Card>
      </main>
    );
  }

  return (
    <main className={AUTH_PAGE}>
      {/* P19.6-T1 AC-13 (ADR-0218 §9): the link's KPM, `?kpm=` or the invitation's. */}
      <LinkBranding />
      {/*
        * The line under the title is the client's *Remove* on a phone (P18.7-T7 AC-1, grey text row 26): from 768px it
        * reads as before. On a phone the title keeps the line's gap below it, so the form does not start against it.
        * **Never on an invite** (a production walk, 2026-10-27): accepting one places them in the leader's office, so
        * the line would contradict the banner under it. The title keeps its gap at every size then.
        */}
      <PublicTitle>
        <h1 className={cn('font-display text-3xl font-bold text-navy', invite || leaderCode ? 'mb-6' : 'max-md:mb-6')}>{t.title}</h1>
      </PublicTitle>
      {/* Nor on a leader's link (P19.10-T2 AC-2): the code places them in the leader's office as the account is made. */}
      {!invite && !leaderCode && (
        <p className={cn('mb-6 mt-1 text-md text-muted', REMOVED_ON_PHONE)}>
          {t.line}
        </p>
      )}

      {/* UI-219 (24 Nov), Appendix A: *✓ Tim <LEADER> · <KPM>* — the team the account joins as it is made. */}
      {(invite || link) && (
        <TeamStrip
          word={t.invite.team}
          leader={invite ? invite.leaderName : link!.leaderName}
          kpm={invite ? invite.kpm.branchName : link!.kpmName}
        />
      )}
      {leaderCode && !link && !error && <Skeleton label={t.invite.checking}><SkeletonText lines={1} /></Skeleton>}

      <Card>
        {invite?.existingAccount ? (
          <div className="flex flex-col gap-3">
            <p className="text-md text-navy">{t.invite.existing}</p>
            <ButtonLink href={signIn} className="self-start">{t.invite.signInToAccept}</ButtonLink>
          </div>
        ) : done ? (
          /*
           * **Nothing was made** (ADR-0245 §3): the address already had an account, or the session could not be read
           * back. Neutral — no word of verifying, which signing in never waits on — with the two ways on: signing in
           * (back to the invite or the code's page, to join from there) and a new password.
           */
          <div className="flex flex-col gap-3">
            <p className="text-md text-navy">{t.sent({ email: <strong>{form.email}</strong> })}</p>
            <p className="text-sm text-muted">{t.sentLine}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <ButtonLink href={signIn}>{t.signIn}</ButtonLink>
              <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm text-muted underline">
                {all.signIn.forgot}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            {error && !refusedField && <ErrorBanner {...error} />}

            <Field label={t.fullName} htmlFor="fullName">
              <TextInput
                id="fullName"
                name="fullName"
                autoComplete="name"
                required
                value={form.fullName}
                onChange={set('fullName')}
              />
            </Field>

            <Field label={t.dateOfBirth} htmlFor="dateOfBirth" error={fieldError('dateOfBirth')}>
              <DateField
                id="dateOfBirth"
                name="dateOfBirth"
                autoComplete="bday"
                required
                value={form.dateOfBirth}
                onChange={(value) => set('dateOfBirth')({ target: { value } })}
                invalid={refusedField === 'dateOfBirth'}
                className="w-full"
              />
            </Field>

            <Field label={t.gender} htmlFor="gender" error={fieldError('gender')}>
              <Select id="gender" name="gender" required value={form.gender} onChange={set('gender')}>
                <option value="">{t.choose}</option>
                {(Object.keys(genders) as Gender[]).map((g) => (
                  <option key={g} value={g}>{genders[g]}</option>
                ))}
              </Select>
            </Field>

            <Field
              label={t.insurer}
              htmlFor="companyId"
              hint={t.insurerHint}
            >
              {invite || link ? (
                // Locked to the inviting KPM's insurer (R1): shown, never chosen.
                <TextInput id="companyId" name="companyId" value={invite ? invite.companyName : link!.companyName} readOnly className="bg-base text-muted" />
              ) : (
              <Select
                id="companyId"
                name="companyId"
                required
                value={form.companyId}
                onChange={set('companyId')}
                disabled={insurers === null}
              >
                <option value="">
                  {insurers === null ? t.loading : t.chooseInsurer}
                </option>
                {(insurers ?? []).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              )}
            </Field>

            <Field
              label={t.agentCode}
              htmlFor="agentCode"
              // The client's words at every size (P18.7-T7 AC-1, grey text row 26).
              hint={t.agentCodeHint}
            >
              <TextInput
                id="agentCode"
                name="agentCode"
                required
                inputMode="numeric"
                autoComplete="off"
                value={form.agentCode}
                onChange={set('agentCode')}
                readOnly={Boolean(invite)}
                className={invite ? 'bg-base text-muted' : undefined}
              />
            </Field>

            <CodeIssuedField
              id="codeIssuedOn"
              value={form.codeIssuedOn}
              onChange={(v) => setForm((f) => ({ ...f, codeIssuedOn: v }))}
              today={today}
              error={fieldError('codeIssuedOn')}
            />

            <Field label={t.status} htmlFor="workStatus" error={fieldError('workStatus')}>
              <Select id="workStatus" name="workStatus" required value={form.workStatus} onChange={set('workStatus')}>
                <option value="">{t.choose}</option>
                {(Object.keys(workStatuses) as WorkStatus[]).map((w) => (
                  <option key={w} value={w}>{workStatuses[w]}</option>
                ))}
              </Select>
            </Field>

            <Field label={t.email} htmlFor="email" hint={t.emailHint}>
              <TextInput
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={set('email')}
              />
            </Field>

            <Field
              label={t.password}
              htmlFor="password"
              hint={rules.hint({ n: PASSWORD_MIN_LENGTH })}
              error={
                tooShort
                  ? rules.tooShort({ n: PASSWORD_MIN_LENGTH })
                  : padded
                    ? rules.padded
                    : undefined
              }
            >
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                required
                value={form.password}
                onChange={set('password')}
                invalid={tooShort || padded}
              />
            </Field>

            <Field
              label={t.confirmPassword}
              htmlFor="confirmPassword"
              error={mismatch ? rules.mismatch : undefined}
            >
              <PasswordInput
                id="confirmPassword"
                name="confirmPassword"
                autoComplete="new-password"
                required
                value={form.confirmPassword}
                onChange={set('confirmPassword')}
                invalid={mismatch}
              />
            </Field>

            <div className="flex flex-col gap-1">
              <Button type="submit" disabled={busy || held} aria-describedby={heldWhy ? 'create-account-held' : undefined}>
                {busy ? t.creating : t.create}
              </Button>
              {heldWhy && <p id="create-account-held" className="text-xs text-muted">{heldWhy}</p>}
            </div>

            <Link href={signIn} className="text-center text-sm text-muted underline">
              {t.haveAccount}
            </Link>
          </form>
        )}
      </Card>
    </main>
  );
}

/** A refusal that means *the link opens nothing* — `404` or `410` — rather than *not now*. */
function isDeadLink(err: ApiError): boolean {
  return err.code === 'NOT_FOUND' || err.code === 'ORG_INVITE_EXPIRED';
}

/**
 * **The green strip** (UI-219 (24 Nov), Appendix A; the stop motion's `note n-grn`): a line check, *Tim*, the leader's
 * NAME in capitals, and the KPM — the one thing the form says differently from the ordinary sign-up.
 */
function TeamStrip({ word, leader, kpm }: { word: string; leader: string; kpm: string }) {
  return (
    <p className="mb-4 flex items-center gap-1.5 rounded-md bg-pill-green px-3 py-2.5 text-md text-pill-green-ink" data-team-strip="">
      <LineIcon name="check" className="h-4 w-4 shrink-0" />
      <span className="min-w-0">
        {word} <strong className="font-bold uppercase">{leader}</strong> · {kpm}
      </span>
    </p>
  );
}
