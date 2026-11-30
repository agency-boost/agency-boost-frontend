'use client';

import { useId, useState } from 'react';
import { Button, ErrorBanner, Field, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Modal } from '@/components/ui/modal';
import { useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { setKeyBenefits, uploadIllustrationFile } from '@/lib/company-products';
import { isPdfFile } from './upload-table-dialog';

/** The bullets the block takes (R7): three to five, or none — the API's `KEY_BENEFITS`. */
const MIN = 3;
const MAX = 5;

/**
 * ***Ilustrasi & manfaat*** (P19.37-T1 AC-3; ADR-0296 §6; R7; the stop motion's C frames 6–7): the illustration's PDF —
 * kept as the product's material *"Ilustrasi manfaat"* — and **three to five benefit bullets, typed by hand** while
 * reading files is on hold (ADR-0262 §4; the stop motion reads them from the file, which comes back with the key) →
 * ***Simpan***. They show first in the agent's *Rincian* and as the product card's one line, at once.
 */
export function BenefitsDialog({ companyId, productId, productName, benefits, fileLabel, onClose, onSaved }: {
  companyId: string;
  productId: string;
  productName: string;
  benefits: string[];
  /** The material already kept, if any. */
  fileLabel: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useMessages(companyProductsMessages).benefits;
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [lines, setLines] = useState<string[]>(() => Array.from({ length: MAX }, (_, i) => benefits[i] ?? ''));
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const filled = lines.map((l) => l.trim()).filter(Boolean);
  const countOk = filled.length === 0 || (filled.length >= MIN && filled.length <= MAX);
  const fileOk = !file || isPdfFile(file);

  async function save() {
    setTried(true);
    if (!countOk || !fileOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (file) await uploadIllustrationFile(companyId, productId, file);
      await setKeyBenefits(companyId, productId, filled);
      onSaved();
    } catch (err) {
      setError(toDisplayError(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={t.title({ product: productName })}
      placement="responsive"
      handle
      closeLabel={t.close}
      onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={onClose}>{t.cancel}</Button>
          <Button className="flex-1" disabled={busy} onClick={() => { void save(); }}>{busy ? t.saving : t.save}</Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBanner {...error} />}
        <Field label={t.file} htmlFor={`${id}-file`} error={tried && !fileOk ? t.notPdf : undefined}>
          <label
            htmlFor={`${id}-file`}
            className="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-hairline px-4 text-md text-navy hover:bg-hover-row"
          >
            <LineIcon name="upload" className="h-5 w-5 text-primary-ink" />
            <span className="min-w-0 truncate">{file?.name ?? (fileLabel ? t.current({ label: fileLabel }) : t.choose)}</span>
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-navy">{t.list}</legend>
          {lines.map((line, i) => (
            <TextInput
              key={i}
              aria-label={t.benefit({ n: i + 1 })}
              maxLength={160}
              value={line}
              invalid={tried && !countOk}
              onChange={(e) => setLines((was) => was.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
          {tried && !countOk && <p role="alert" className="text-sm font-semibold text-alert">{t.count}</p>}
        </fieldset>
        <p className="text-sm text-muted">{t.note}</p>
      </div>
    </Modal>
  );
}
