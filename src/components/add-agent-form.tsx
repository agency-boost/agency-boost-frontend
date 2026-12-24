'use client';

import { useEffect, useId, useState } from 'react';
import { InviteShare } from '@/components/invite-share';
import { InviteShareBlock } from '@/components/invite-share-block';
import { CodeIssuedField } from '@/components/personal-fields';
import { Button, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { messagesIn } from '@/i18n/catalogue';
import { SOURCE_LANGUAGE } from '@/i18n/language';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { addAgentMessages } from '@/i18n/messages/add-agent';
import { codeIssuedMessages } from '@/i18n/messages/code-issued';
import { confirmationMessages } from '@/i18n/messages/confirmations';
import { uiV1Messages } from '@/i18n/messages/ui-v1';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { heldBecause } from '@/lib/disabled-reason';
import { formatCalendarDay } from '@/lib/format';
import { codeIssuedLate } from '@/lib/joining';
import { useDebounced } from '@/lib/use-debounced';
import {
  addAgent, AGENT_CODE_DIGITS, checkAgentCode, INVITE_NAME_MAX, type AddAgentResult, type AgentCodeCheck, type SharedInvite,
} from '@/lib/invites';
import { myLeaderCode, type MyLeaderCode } from '@/lib/join';
import { nationalDigits, normalisedPhone, PHONE_COUNTRY_PREFIX, PHONE_NATIONAL_DIGITS } from '@/lib/phone-number';

/**
 * **The form's words, in English** (ADR-0170 §1): the client's four labels, and ours around them — the catalogue's
 * source (`i18n/messages/add-agent.ts`; P18.10-T4). Kept for the Unit Dashboard's header, whose words have not moved
 * yet (`ADD_AGENT_COPY.open`); **a screen reads the reader's language instead**: `useMessages(addAgentMessages)`.
 */
export const ADD_AGENT_COPY = messagesIn(addAgentMessages, SOURCE_LANGUAGE);

/** The fields the server names in a refusal, said under their own field. */
const FIELD_OF: Record<string, 'agentCode' | 'fullName' | 'phone' | 'codeIssuedOn'> = {
  agentCode: 'agentCode', fullName: 'fullName', phone: 'phone', codeIssuedOn: 'codeIssuedOn', companyJoinMonth: 'codeIssuedOn',
};

type Outcome = AgentCodeCheck['outcome'];
const PILL = {
  blue: 'bg-pill-blue text-pill-blue-ink', green: 'bg-pill-green text-pill-green-ink',
  amber: 'bg-pill-amber text-pill-amber-ink', red: 'bg-pill-red text-pill-red-ink',
} as const;
/**
 * **What each answer of the code check does to the form** (owner, 24 Dec 2026): its colour — green goes ahead now, amber
 * asks for care, red is refused — whether it holds the button (saving would be refused), and the button's words.
 * `free` says nothing.
 */
const OUTCOME: Record<Exclude<Outcome, 'free'>, { tone: keyof typeof PILL; holds?: true; submit?: 'addToUnit' | 'requestTransfer' }> = {
  has_account: { tone: 'blue' },
  will_link: { tone: 'green', submit: 'addToUnit' },
  transfer: { tone: 'amber', submit: 'requestTransfer' },
  invite_pending: { tone: 'amber', holds: true },
  in_your_unit: { tone: 'amber', holds: true },
  // Refused only when they accept: said now, not held.
  in_another_kpm: { tone: 'red' },
  own_code: { tone: 'red', holds: true },
  not_taggable: { tone: 'red', holds: true },
};

/**
 * **+ Tambah anggota** (P18.8-T3 AC-1, ADR-0170 §1; the client's R1, UI-001; owner 24 Dec 2026): one form — *Agent
 * code*, *Name*, *WhatsApp number*, *Tanggal kode agen terbit*; they join today, which the form says — on `/new-hires` and the Unit Dashboard's roster header, for a leader's own
 * unit and, given `leader`, the Owner's or an Admin's choice of unit. A dialog on the shared `Modal`, its actions in
 * the footer.
 *
 * **The server decides by the agent code** and says which (`onAdded`): somebody with no account is **invited**, and
 * the dialog turns into the invite's share step — *Share on WhatsApp*, *Copy link*, a QR — shown once; an account
 * with no leader here is **linked** now; one under another leader is a **transfer requested**. The last two close the
 * dialog and the screen confirms them. A refusal stays in the dialog, under the field it names where it names one.
 *
 * **Its words are the catalogue's** (`add-agent.ts`; P18.10-T4), today's date in a refusal written in the figures'
 * language. Why *Add agent* is held is `heldBecause`'s sentence (`lib/disabled-reason.ts`), the fields' own labels in it.
 *
 * **UI V1 (UI-024, owner 30 Oct)**: **a centred modal at every size**, scrolling inside itself above the tab bar. For the
 * reader's own unit it opens on **their leader code's share block** — *Kode leader AGUS01*, *Salin tautan · Salin kode ·
 * QR · WhatsApp* (`InviteShareBlock`, the one User Management's *Undang seseorang* uses; *Tautan disalin ✓* / *Kode
 * disalin ✓*, the confirmations') — then *atau kirim undangan langsung* and the four fields: *Nomor WhatsApp* behind a fixed `+62` (9 to 13
 * digits, as *Isi nomor WhatsApp* takes it), the join date today by default and never later. ***Tambah & kirim
 * undangan*** stays grey until the three required fields are filled; why is said to a screen reader only (no *Masih
 * diperlukan…* line). **The server sends no message** (data honesty, parity row): an invite turns the modal into its
 * share step, and once the leader sends it on WhatsApp the modal closes and the page says *Undangan terkirim ke {nama}*
 * (`onSent`) — never before.
 */
export function AddAgentDialog({
  open, onClose, today, leader, onAdded, onSent, fromRecruit,
}: {
  open: boolean;
  onClose: () => void;
  /** The office's today: the join date's default and its latest. */
  today: string;
  /** The unit, when it is not the reader's own (the Owner or an Admin on somebody's Unit Dashboard). */
  leader?: { membershipId: string; name: string } | null;
  onAdded: (result: AddAgentResult) => void;
  /** An invite sent on WhatsApp from the share step (UI-024): the modal has closed; the caller confirms it. */
  onSent?: (name: string) => void;
  /**
   * ***Tambahkan ke unit ›*** on the Unit Dashboard's *Potensi* tab (P19.1-T6 AC-7; UI-155): the kandidat's name, typed
   * in, and their recruitment lead, which the server links to the membership the form makes.
   */
  fromRecruit?: { fullName: string; leadId: string } | null;
}) {
  const t = useMessages(addAgentMessages);
  const codeWords = useMessages(codeIssuedMessages);
  const confirmed = useMessages(confirmationMessages);
  const phoneWords = useMessages(uiV1Messages).contact;
  const figures = useFigureLanguage();
  const language = useLanguage();
  const id = useId();
  const [code, setCode] = useState<MyLeaderCode | null>(null);
  const [form, setForm] = useState({ agentCode: '', fullName: '', phone: '', codeIssuedOn: '' });
  const [checked, setChecked] = useState<{ code: string; answer: AgentCodeCheck } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [shared, setShared] = useState<SharedInvite | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError(null);
  };
  const close = () => {
    setForm({ agentCode: '', fullName: '', phone: '', codeIssuedOn: '' });
    setChecked(null);
    setShared(null);
    setError(null);
    setTouched({});
    onClose();
  };

  // *Tambahkan ke unit ›* from Potensi: the kandidat's name, typed in.
  useEffect(() => {
    if (open && fromRecruit) setForm((f) => ({ ...f, fullName: fromRecruit.fullName }));
  }, [open, fromRecruit]);

  // The reader's own leader code, for the share block — only for their own unit, and only once the modal opens.
  useEffect(() => {
    if (!open || leader || code) return;
    let live = true;
    myLeaderCode().then((mine) => { if (live) setCode(mine); }).catch(() => undefined);
    return () => { live = false; };
  }, [open, leader, code]);

  // What the form can say before the server does. The server's check remains the real one.
  const agentCode = form.agentCode.trim();
  const badCode = agentCode !== '' && !AGENT_CODE_DIGITS.test(agentCode);

  // What saving would do with the code, asked once the typing pauses (owner, 24 Dec 2026): a failure (the hourly limit
  // among them) only leaves the note out — the save is checked again either way.
  const settled = useDebounced(agentCode);
  useEffect(() => {
    if (!open || settled.length < 4 || !AGENT_CODE_DIGITS.test(settled)) return;
    let live = true;
    checkAgentCode(settled, leader?.membershipId)
      .then((answer) => { if (live) setChecked({ code: settled, answer }); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [open, settled, leader?.membershipId]);
  const answer = checked?.code === agentCode && checked.answer.outcome !== 'free' ? checked.answer : null;
  const outcome = answer ? OUTCOME[answer.outcome as Exclude<Outcome, 'free'>] : null;
  const checkWords = answer
    ? ('fullName' in answer ? t.check[answer.outcome]({ name: answer.fullName }) : t.check[answer.outcome as Exclude<Outcome, 'free' | 'in_your_unit' | 'will_link'>])
    : null;
  const badNumber = form.phone.trim() !== '' && touched.phone && nationalDigits(form.phone) === null;
  const lateIssued = codeIssuedLate(form.codeIssuedOn, today);
  const refused = error?.details?.field ? FIELD_OF[String(error.details.field)] : undefined;
  const fieldError = (key: keyof typeof form) => (refused === key ? error?.message : undefined);

  const missing = [
    [!agentCode, t.agentCode],
    [!form.fullName.trim(), t.name],
    [!form.phone.trim(), t.whatsApp],
    [!form.codeIssuedOn, codeWords.label],
  ].filter(([empty]) => empty).map(([, label]) => label as string);
  const wrong = badCode || lateIssued || Boolean(outcome?.holds)
    || (form.phone.trim() !== '' && nationalDigits(form.phone) === null);
  const held = !busy && (missing.length > 0 || wrong);
  const heldWhy = held ? heldBecause({ missing, fix: wrong ? t.fix : null }, language) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched({ phone: true });
    if (held) return;
    setBusy(true);
    setError(null);
    try {
      const result = await addAgent({
        agentCode,
        fullName: form.fullName.trim(),
        phone: normalisedPhone(form.phone) ?? form.phone.trim(),
        joinDate: today,
        codeIssuedOn: form.codeIssuedOn,
        ...(leader ? { leaderMembershipId: leader.membershipId } : {}),
        ...(fromRecruit ? { recruitLeadId: fromRecruit.leadId } : {}),
      });
      onAdded(result);
      if (result.outcome === 'invited') setShared({ invite: result.invite, link: result.link });
      else close();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.error : toDisplayError(err));
    } finally {
      setBusy(false);
    }
  }

  const title = shared
    ? t.inviteTitle({ name: shared.invite.fullName })
    : leader ? t.titleFor({ leader: leader.name }) : t.title;

  return (
    <Modal
      open={open}
      title={title}
      onClose={close}
      placement="center"
      className="max-w-[30rem]"
      footer={shared ? (
        <Button onClick={close}>{t.done}</Button>
      ) : (
        <div className="flex flex-col gap-1">
          <Button
            type="submit"
            form={`${id}-form`}
            disabled={busy || held}
            aria-describedby={heldWhy ? `${id}-held` : undefined}
            className="w-full max-md:min-h-11"
          >
            {busy ? t.adding : outcome?.submit ? t[outcome.submit] : t.submitInvite}
          </Button>
          {/* UI-024: no *Masih diperlukan…* line on the screen; a screen reader still hears why it is held. */}
          {heldWhy && <p id={`${id}-held`} className="sr-only">{heldWhy}</p>}
        </div>
      )}
    >
      {shared ? (
        <InviteShare
          {...shared}
          onShared={() => {
            const name = shared.invite.fullName;
            close();
            onSent?.(name);
          }}
        />
      ) : (
        <form id={`${id}-form`} onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {!leader && code && (
            <>
              <InviteShareBlock
                code={code.code}
                link={code.url}
                variant="modal"
                copiedLink={confirmed.linkCopied}
                copiedCode={confirmed.codeCopied}
              />
              <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-divider after:h-px after:flex-1 after:bg-divider">
                {t.orInvite}
              </p>
            </>
          )}
          {error && !refused && <ErrorBanner {...error} />}
          <Field
            label={t.agentCode}
            htmlFor={`${id}-code`}
            hint={t.agentCodeHint}
            error={badCode ? t.badCode : fieldError('agentCode')}
          >
            <TextInput
              id={`${id}-code`}
              inputMode="numeric"
              autoComplete="off"
              placeholder={t.codePlaceholder}
              value={form.agentCode}
              invalid={badCode || refused === 'agentCode'}
              onChange={(e) => set('agentCode')(e.target.value)}
            />
          </Field>
          {outcome && checkWords && (
            <p className={`-mt-2 rounded-md px-3 py-2 text-sm ${PILL[outcome.tone]}`} aria-live="polite">{checkWords}</p>
          )}
          <Field label={t.name} htmlFor={`${id}-name`} error={fieldError('fullName')}>
            <TextInput
              id={`${id}-name`}
              autoComplete="off"
              placeholder={t.namePlaceholder}
              maxLength={INVITE_NAME_MAX}
              value={form.fullName}
              invalid={refused === 'fullName'}
              onChange={(e) => set('fullName')(e.target.value)}
            />
          </Field>
          <Field
            label={t.whatsApp}
            htmlFor={`${id}-phone`}
            hint={t.whatsAppHint}
            error={badNumber ? phoneWords.invalid(PHONE_NATIONAL_DIGITS) : fieldError('phone')}
          >
            {/* The fixed +62 (UI-024): what is typed after it is the national number, as *Isi nomor WhatsApp* takes it. */}
            <span className="flex items-stretch">
              <span aria-hidden="true" className="flex items-center rounded-l-md border border-r-0 border-line bg-base px-3 text-md font-semibold text-navy">
                {PHONE_COUNTRY_PREFIX}
              </span>
              <TextInput
                id={`${id}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder={t.phonePlaceholder}
                value={form.phone}
                invalid={Boolean(badNumber) || refused === 'phone'}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                onChange={(e) => set('phone')(e.target.value)}
                className="min-w-0 flex-1 rounded-l-none"
              />
            </span>
          </Field>
          <CodeIssuedField
            id={`${id}-code-issued`}
            value={form.codeIssuedOn}
            onChange={set('codeIssuedOn')}
            today={today}
            error={fieldError('codeIssuedOn')}
          />
          <p className="text-xs text-muted">
            {t.joinedToday({ today: formatCalendarDay(today, figures) })}{leader ? '' : ` ${t.ownUnit}`}
          </p>
        </form>
      )}
    </Modal>
  );
}
