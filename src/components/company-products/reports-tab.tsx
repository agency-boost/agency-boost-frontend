'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Cell, DataTable, Row } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ErrorBanner } from '@/components/ui/field';
import { SkeletonTable } from '@/components/ui/skeleton';
import { TonePill } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { premiumReportPhoto, readPremiumReports, resolvePremiumReport, type PremiumReport } from '@/lib/company-products';
import { formatRupiah, formatRupiahCompact } from '@/lib/format';
import { useMediaQuery } from '@/lib/use-media-query';

/**
 * ***Laporan agen*** (P19.37-T3 AC-1; ADR-0296 §8; R6; UI-255; the stop motion's C frame 8): every agent's *Premi tidak
 * sesuai?*, newest first — the agent, the product and the inputs (*PRUCinta · 36 th · L · 500 jt*), *Di app*, the
 * illustration's amount (red where it differs), *Foto* (*Lihat*) and, while open, ***Sudah benar*** or ***Perbaiki
 * tabel*** — which marks the report and opens that product's *Unggah*. The tab's number is the open ones (OD-494). For
 * the Super Admin and the holders of *Kelola data produk*; the API refuses anybody else. A table from 1024px, rows below.
 */
export function ReportsTab({ companyId, onChanged, fixHref }: {
  companyId: string;
  onChanged: () => void;
  fixHref: (productId: string) => string;
}) {
  const t = useMessages(companyProductsMessages).reports;
  const retry = useMessages(companyProductsMessages).retry;
  const figures = useFigureLanguage();
  const router = useRouter();
  const wide = useMediaQuery('desktop');
  const [reports, setReports] = useState<PremiumReport[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setReports((await readPremiumReports(companyId)).reports);
      setError(null);
    } catch (err) {
      setError(toDisplayError(err));
    }
  }, [companyId]);
  useEffect(() => { void load(); }, [load]);

  async function resolve(report: PremiumReport, resolution: 'correct' | 'fix') {
    setBusy(report.id);
    try {
      await resolvePremiumReport(companyId, report.id, resolution);
      onChanged();
      if (resolution === 'fix') {
        router.push(fixHref(report.product.id));
        return;
      }
      await load();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }

  async function photo(report: PremiumReport) {
    try {
      const { url } = await premiumReportPhoto(companyId, report.id);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      setError(toDisplayError(err));
    }
  }

  if (error && !reports) {
    return (
      <div className="flex flex-col gap-2">
        <ErrorBanner {...error} />
        <Button variant="secondary" className="self-start" onClick={() => { void load(); }}>{retry}</Button>
      </div>
    );
  }
  if (!reports) {
    return <SkeletonTable caption={t.loading} columns={[t.columns.agent, t.columns.product, t.columns.app, t.columns.illustration, t.columns.photo]} />;
  }
  if (reports.length === 0) return <div className="rounded-lg border border-card-edge bg-card"><EmptyState title={t.empty} /></div>;

  const inputsOf = (r: PremiumReport) => t.inputs({
    product: [r.product.name, r.inputs.plan].filter(Boolean).join(' · '),
    age: r.inputs.age,
    gender: t.genderShort[r.inputs.gender],
    up: r.inputs.upMinor !== null ? formatRupiahCompact(r.inputs.upMinor, { lossless: true }, figures) : '',
  });
  const app = (r: PremiumReport) => (r.appPremiumMinor === null ? '—' : formatRupiah(r.appPremiumMinor, figures));
  const official = (r: PremiumReport) => (
    <span className={r.appPremiumMinor !== null && r.appPremiumMinor !== r.officialPremiumMinor ? 'font-bold text-alert' : undefined}>
      {formatRupiah(r.officialPremiumMinor, figures)}
    </span>
  );
  const photoOf = (r: PremiumReport) => (r.hasPhoto
    ? <Button variant="inline" className="text-primary-ink" onClick={() => { void photo(r); }}>{t.see}</Button>
    : <span className="text-muted">—</span>);
  const actions = (r: PremiumReport) => (r.status === 'open' ? (
    <span className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={busy === r.id} onClick={() => { void resolve(r, 'correct'); }}>{t.correct}</Button>
      <Button variant="secondary" disabled={busy === r.id} onClick={() => { void resolve(r, 'fix'); }}>{t.fix}</Button>
    </span>
  ) : (
    <TonePill tone={r.status === 'correct' ? 'green' : 'amber'}>{t.statuses[r.status]}</TonePill>
  ));
  const agent = (r: PremiumReport) => (
    <span className="flex flex-col">
      <span className="font-bold uppercase text-navy">{r.agent.name ?? t.agentUnknown}</span>
      {r.kpm.code && <span className="text-sm text-muted">{t.kpm({ code: r.kpm.code })}</span>}
    </span>
  );

  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorBanner {...error} />}
      {wide ? (
        <DataTable
          caption={t.caption}
          columns={[t.columns.agent, t.columns.product, t.columns.app, t.columns.illustration, t.columns.photo, { label: t.fix, visuallyHidden: true }]}
        >
          {reports.map((r) => (
            <Row key={r.id} data-row={r.id}>
              <Cell>{agent(r)}</Cell>
              <Cell>{inputsOf(r)}</Cell>
              <Cell className="whitespace-nowrap">{app(r)}</Cell>
              <Cell className="whitespace-nowrap">{official(r)}</Cell>
              <Cell>{photoOf(r)}</Cell>
              <Cell className="text-right">{actions(r)}</Cell>
            </Row>
          ))}
        </DataTable>
      ) : (
        <ul aria-label={t.caption} className="overflow-hidden rounded-lg bg-card [&>li+li]:border-t [&>li+li]:border-divider">
          {reports.map((r) => (
            <li key={r.id} data-row={r.id} className="flex flex-col gap-2 px-4 py-3">
              {agent(r)}
              <span className="text-md text-navy">{inputsOf(r)}</span>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-md">
                <span><span className="text-muted">{t.columns.app}:</span> {app(r)}</span>
                <span><span className="text-muted">{t.columns.illustration}:</span> {official(r)}</span>
                <span className="inline-flex items-center gap-1"><span className="text-muted">{t.columns.photo}:</span> {photoOf(r)}</span>
              </span>
              <span className="flex justify-start">{actions(r)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
