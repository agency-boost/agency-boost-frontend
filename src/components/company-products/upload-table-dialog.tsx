'use client';

import { useId, useState } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Button, ErrorBanner, Field, Select, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Modal } from '@/components/ui/modal';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import {
  applyPremiumTable, uploadPremiumTable, type PackageAnswers, type PackageQuestion, type PackageSample, type PremiumImportPreview,
} from '@/lib/company-products';
import { formatCalendarDay, formatNumber, formatRupiah, formatRupiahCompact } from '@/lib/format';
import { deleteRateTable, type RateTableView } from '@/lib/product-data';

/** Each question's choice as the select holds it; `''` is not answered yet. */
type Choice = Record<string, string>;

/** A file the reading on hold cannot take (OD-497): a PDF, by its name or its type. */
export function isPdfFile(file: File): boolean {
  return /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
}

/**
 * ***Unggah* a premium table** (P19.37-T1 AC-3, T2 AC-1, AC-3; ADR-0296 §3, §4; R7; UI-251; the stop motion's C frames
 * 3–4): the file (Excel or CSV) and ***Berlaku mulai*** → ***Baca file*** → ***lama → baru*** — the two sample lines
 * (*Laki-laki · tidak merokok · 36 th · UP 500 jt · bulan*), what was read (*Dibaca: umur 21–60 · …* and the count of prices) —
 * and **a question for each thing the file does not say** (*Harga perokok = bukan perokok. Benar?*, *Masa bayar tidak ada
 * di file*, *3 bulan tidak ada di file · faktor?* …), each with its answer on the right → ***Terapkan***. Nothing applies
 * before *Terapkan*; *Batal* deletes the draft. **A PDF answers *"File belum bisa dibaca, coba Excel/CSV"*** in one line,
 * here and on the server (OD-497) — never the Anthropic sentence.
 */
export function UploadTableDialog({ companyId, productId, productName, onClose, onApplied }: {
  companyId: string;
  productId: string;
  productName: string;
  onClose: () => void;
  onApplied: (version: RateTableView) => void;
}) {
  const t = useMessages(companyProductsMessages).upload;
  const figures = useFigureLanguage();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState('');
  const [preview, setPreview] = useState<PremiumImportPreview | null>(null);
  const [choice, setChoice] = useState<Choice>({});
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [pdf, setPdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function read() {
    if (!file || !from || busy) return;
    if (isPdfFile(file)) {
      setPdf(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const answer = await uploadPremiumTable(companyId, productId, file, from);
      setPreview(answer);
      // 3 and 6 bulan start empty, as the stop motion has them (*Kosongkan*); everything else is the person's to answer.
      setChoice(Object.fromEntries(answer.questions.map((q) => [q.key, q.key === 'quarterly' || q.key === 'semiannual' ? 'none' : ''])));
    } catch (err) {
      const shown = toDisplayError(err);
      if (shown.code === 'PREMIUM_FILE_UNREADABLE') setPdf(true);
      else setError(shown);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (preview) await deleteRateTable(companyId, preview.rateTableId).catch(() => undefined);
    onClose();
  }

  const questions = preview?.questions ?? [];
  const declined = questions.some((q) => choice[q.key] === 'no');
  const numberOk = (key: string) => {
    const n = Number((numbers[key] ?? '').replace(',', '.'));
    return Number.isFinite(n) && n > 0;
  };
  const answered = questions.every((q) => {
    const c = choice[q.key] ?? '';
    if (c === '') return false;
    return (c === 'divide' || c === 'factor') ? numberOk(q.key) : true;
  });

  function answers(): PackageAnswers {
    const out: Record<string, unknown> = {};
    for (const q of questions) {
      const c = choice[q.key];
      const n = Number((numbers[q.key] ?? '').replace(',', '.'));
      if (q.key === 'payTerm') out.payTerm = c === 'none' ? 'none' : Number(c);
      else if (q.key === 'smokerSame' || q.key === 'productName' || q.key === 'fixedPremiumFrequency') out[q.key] = c;
      else out[q.key] = c === 'none' ? 'none' : c === 'divide11' ? { divideBy: 11 } : c === 'divide' ? { divideBy: n } : { factor: n };
    }
    return out as PackageAnswers;
  }

  async function apply() {
    if (!preview || !answered || declined || busy) return;
    setBusy(true);
    setError(null);
    try {
      onApplied(await applyPremiumTable(companyId, preview.rateTableId, answers()));
    } catch (err) {
      setError(toDisplayError(err));
      setBusy(false);
    }
  }

  const sampleLabel = (s: PackageSample) => t.sample({
    gender: s.gender === 'male' ? t.male : t.female,
    smoker: s.smoker === null ? '' : s.smoker ? t.smoker : t.nonSmoker,
    age: s.age,
    up: [s.variant, s.plan, s.option].filter(Boolean).join(' · ')
      || (s.upMinor !== null ? t.upOf({ up: formatRupiahCompact(s.upMinor, { lossless: true }, figures) }) : ''),
    frequency: s.frequency ? t.frequency[s.frequency] : '',
  });

  const footer = preview ? (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => { void cancel(); }}>{t.cancel}</Button>
      <Button className="flex-1" disabled={busy || !answered || declined} onClick={() => { void apply(); }}>{busy ? t.applying : t.apply}</Button>
    </div>
  ) : (
    <Button className="w-full" disabled={busy || !file || !from} onClick={() => { void read(); }}>{busy ? t.reading : t.read}</Button>
  );

  return (
    <Modal open title={t.title({ product: productName })} placement="responsive" handle closeLabel={t.close} onClose={() => { void cancel(); }} footer={footer}>
      <div className="flex flex-col gap-4">
        {error && <ErrorBanner {...error} />}
        {!preview && (
          <>
            <Field label={t.file} htmlFor={`${id}-file`}>
              <label
                htmlFor={`${id}-file`}
                className="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-hairline px-4 text-md text-navy hover:bg-hover-row"
              >
                <LineIcon name="upload" className="h-5 w-5 text-primary-ink" />
                <span className="min-w-0 truncate">{file?.name ?? t.choose}</span>
              </label>
              <input
                id={`${id}-file`}
                type="file"
                accept=".csv,.xlsx,.pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
                className="sr-only"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPdf(false); }}
              />
            </Field>
            {pdf && <p role="alert" data-pdf-refused="" className="text-md font-semibold text-alert">{t.pdf}</p>}
            <Field label={t.effectiveFrom} htmlFor={`${id}-from`}>
              <DateField id={`${id}-from`} value={from} onChange={setFrom} />
            </Field>
          </>
        )}
        {preview && (
          <>
            <ul className="[&>li+li]:border-t [&>li+li]:border-divider">
              {preview.samples.map((s, i) => (
                <li key={i} data-sample="" className="flex items-baseline justify-between gap-3 py-2 text-md">
                  <span className="min-w-0 text-navy">{sampleLabel(s)}</span>
                  <span className="shrink-0 whitespace-nowrap font-bold text-navy">
                    {s.oldMinor !== null && s.oldMinor !== s.newMinor && <span className="font-normal text-muted">{formatRupiah(s.oldMinor, figures)} → </span>}
                    {formatRupiah(s.newMinor, figures)}
                  </span>
                </li>
              ))}
              <li className="flex items-baseline justify-between gap-3 py-2 text-md">
                <span className="min-w-0 text-navy">{t.summary({
                  ages: `${preview.summary.ages.min}–${preview.summary.ages.max}`,
                  ups: preview.summary.ups.length > 0
                    ? `UP ${formatRupiahCompact(preview.summary.ups[0], { lossless: true }, figures)}${preview.summary.ups.length > 1 ? ` – ${formatRupiahCompact(preview.summary.ups[preview.summary.ups.length - 1], { lossless: true }, figures)}` : ''}`
                    : [...preview.summary.variants, ...preview.summary.plans].slice(0, 4).join(', '),
                  frequencies: preview.summary.frequencies.map((f) => t.frequency[f]).join(' & '),
                })}</span>
                <b className="shrink-0 whitespace-nowrap text-navy">{t.prices({ n: formatNumber(preview.summary.rows, undefined, figures) })}</b>
              </li>
              {preview.diff && preview.old && (
                <li className="py-2 text-md text-navy">{t.diff({ version: preview.old.version, ...preview.diff })}</li>
              )}
              {preview.old && !preview.diff && (
                <li className="py-2 text-md text-navy">{t.old({ version: preview.old.version, date: formatCalendarDay(preview.old.effectiveFrom, figures) })}</li>
              )}
            </ul>
            {questions.length > 0 && (
              <ul className="flex flex-col gap-3">
                {questions.map((q) => (
                  <Question
                    key={q.key}
                    question={q}
                    product={productName}
                    premium={preview.summary.fixedPremiumMinor !== null ? formatRupiah(preview.summary.fixedPremiumMinor, figures) : ''}
                    value={choice[q.key] ?? ''}
                    number={numbers[q.key] ?? ''}
                    onChange={(v) => setChoice((was) => ({ ...was, [q.key]: v }))}
                    onNumber={(v) => setNumbers((was) => ({ ...was, [q.key]: v }))}
                  />
                ))}
              </ul>
            )}
            {declined && <p role="alert" className="text-md font-semibold text-alert">{t.declined}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}

/** One question: the amber line, its answer on the right, and a number where *dibagi* or *dikali* asks for one. */
function Question({ question, product, premium, value, number, onChange, onNumber }: {
  question: PackageQuestion;
  product: string;
  premium: string;
  value: string;
  number: string;
  onChange: (value: string) => void;
  onNumber: (value: string) => void;
}) {
  const t = useMessages(companyProductsMessages).upload;
  const id = useId();
  const q = question.key;
  const text = q === 'fixedPremiumFrequency' ? t.questions.fixedPremiumFrequency({ premium })
    : q === 'productName' ? t.questions.productName({ file: String(question.facts.file ?? ''), product })
      : t.questions[q];
  const options: [string, string][] = q === 'smokerSame' || q === 'productName' ? [['yes', t.answers.yes], ['no', t.answers.no]]
    : q === 'payTerm' ? [...[5, 10, 15, 20].map((n) => [String(n), t.answers.years({ n })] as [string, string]), ['none', t.answers.leaveEmpty]]
      : q === 'fixedPremiumFrequency' ? [['monthly', t.answers.perMonth], ['annual', t.answers.perYear], ['none', t.answers.leaveEmpty]]
        : [
          ...(q === 'monthly' ? [['divide11', '÷ 11'] as [string, string]] : []),
          ['divide', t.answers.divideBy], ['factor', t.answers.factor], ['none', t.answers.leaveEmpty],
        ];
  return (
    <li data-question={q} className="flex flex-col gap-2 rounded-lg bg-primary-50 px-3 py-2 md:flex-row md:items-center">
      <span className="flex min-w-0 flex-1 items-start gap-2 text-md font-semibold text-primary-ink">
        <LineIcon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
        <span id={`${id}-q`}>{text}</span>
      </span>
      <span className="flex shrink-0 gap-2">
        <Select aria-labelledby={`${id}-q`} value={value} onChange={(e) => onChange(e.target.value)} className="md:w-44">
          <option value="" disabled>—</option>
          {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </Select>
        {(value === 'divide' || value === 'factor') && (
          <TextInput
            aria-label={t.answers.number({ question: text })}
            inputMode="decimal"
            value={number}
            onChange={(e) => onNumber(e.target.value)}
            className="w-24"
          />
        )}
      </span>
    </li>
  );
}
