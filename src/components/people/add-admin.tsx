'use client';

import { useId, useState } from 'react';
import { Button, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { HEADER_CONTROL } from '@/components/ui/header-control';
import { Modal } from '@/components/ui/modal';
import { useMessages } from '@/i18n/language-provider';
import { adminsMessages } from '@/i18n/messages/admins';
import { memberSheetMessages } from '@/i18n/messages/member-sheet';
import type { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';

export type AddAdminTab = 'email' | 'pick';

/**
 * ***Tambah admin*'s two ways** (P19.32-T3 AC-1; ADR-0291 §4; UI-221 (24 Nov); the stop motion's section C, frame 2):
 * *Undang via email* — office staff, not agents — and *Pilih anggota*, today's list. Drawn as the segmented track is, at
 * the head of whichever dialog is open; each half is a button that says whether it is the one shown (`aria-pressed`),
 * since each opens a dialog of its own rather than a panel in this one.
 */
export function AddAdminTabs({ active, onSelect }: { active: AddAdminTab; onSelect: (tab: AddAdminTab) => void }) {
  const t = useMessages(adminsMessages).staff;
  const tabs: readonly [AddAdminTab, string][] = [['email', t.byEmail], ['pick', t.pickMember]];
  return (
    <div role="group" aria-label={t.tabs} className="mb-3 flex w-full rounded-lg border border-hairline bg-base p-[3px]">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={active === id}
          onClick={() => onSelect(id)}
          className={cn(
            'flex-1 rounded-md px-2.5 py-2 transition-colors',
            HEADER_CONTROL,
            active === id ? 'bg-secondary text-secondary-contrast' : 'text-muted hover:text-navy',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * ***Undang via email*** (P19.32-T3 AC-1; the stop motion's section C, frames 3–4): *Nama* and *Email* — no agent code,
 * no insurer — and *Kirim undangan*, held until both are filled. The server makes the account and emails the link.
 */
export function InviteStaffDialog({
  onSelectTab, onSend, onClose, busy, error,
}: {
  onSelectTab: (tab: AddAdminTab) => void;
  onSend: (body: { fullName: string; email: string }) => void;
  onClose: () => void;
  busy: boolean;
  error: ApiError | null;
}) {
  const words = useMessages(adminsMessages);
  const t = words.staff;
  const sheet = useMessages(memberSheetMessages);
  const id = useId();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const ready = fullName.trim().length > 0 && email.trim().length > 0;
  return (
    <Modal
      open
      title={words.pickTitle}
      onClose={onClose}
      className="max-w-[32rem]"
      footer={(
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" className="min-h-11 w-full rounded-pill" onClick={onClose}>{sheet.cancel}</Button>
          <Button
            type="submit"
            form={`${id}-form`}
            className="min-h-11 w-full rounded-pill"
            disabled={busy || !ready}
          >
            {busy ? t.sending : t.send}
          </Button>
        </div>
      )}
    >
      <AddAdminTabs active="email" onSelect={onSelectTab} />
      {error && <div className="mb-2"><ErrorBanner {...error} /></div>}
      <form
        id={`${id}-form`}
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) onSend({ fullName: fullName.trim(), email: email.trim() });
        }}
      >
        <Field label={t.name} htmlFor={`${id}-name`}>
          <TextInput id={`${id}-name`} autoComplete="name" placeholder={t.name} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label={t.email} htmlFor={`${id}-email`}>
          <TextInput
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
