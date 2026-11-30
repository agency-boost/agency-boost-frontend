'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Cell, DataTable, Row } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ErrorBanner, Switch } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Segmented } from '@/components/ui/segmented';
import { SkeletonCards, SkeletonTable } from '@/components/ui/skeleton';
import { TonePill } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { setProductOffered } from '@/lib/company-products';
import { formatCalendarDay } from '@/lib/format';
import { readProductDataOverview, type ProductDataOverview, type ProductDataRow } from '@/lib/product-data';
import { useMediaQuery } from '@/lib/use-media-query';

/**
 * *Laporan agen* and *Akses*, one tab at a time: fetched when the tab is first opened (the bundle, 2026-11-30), each tab's
 * own skeleton standing in until its code arrives.
 */
const ReportsTab = dynamic(() => import('./reports-tab').then((m) => m.ReportsTab), { ssr: false, loading: () => <ReportsWait /> });
const AccessTab = dynamic(() => import('./access-tab').then((m) => m.AccessTab), { ssr: false, loading: () => <AccessWait /> });

function ReportsWait() {
  const t = useMessages(companyProductsMessages).reports;
  return <SkeletonTable caption={t.loading} columns={[t.columns.agent, t.columns.product, t.columns.app, t.columns.illustration, t.columns.photo]} />;
}

function AccessWait() {
  return <SkeletonCards count={2} label={useMessages(companyProductsMessages).access.loading} />;
}

type Tab = 'products' | 'reports' | 'access';

/**
 * **A company's products, on one page** (P19.37-T1 AC-1, AC-2, AC-4; ADR-0296 §1, §2; R7; UI-257, UI-252; the stop
 * motion's C frame 1): tabs ***Produk · Laporan agen · Akses***, and one row per product — ***Aktif*** (the switch, on at
 * once for every KPM of the company), *Produk*, *Katalog & attack plan* (*Terisi* / *Belum*), *Tabel premi* (its date, or
 * amber *Belum ada*), *Ilustrasi & manfaat* (*Ada* / amber *Belum ada*) and ›. A product switched off is greyed.
 *
 * The Super Admin's at *Perusahaan › {company} › Produk*, and the same screen for a holder of *Kelola data produk* on
 * *Data produk*. **`canManage` is the caller's and the server's together**: a reader who may only read sees the switches
 * disabled, no *Laporan agen*, no *Akses* — and the API refuses the writes too. *Akses* is the Super Admin's (`access`).
 *
 * **Laptop-first, phone-safe**: from 1024px the table; below it one row per product, the switch beside the name and the
 * three states under it, wrapping — nothing scrolls sideways.
 */
export function CompanyProductsScreen({
  companyId, canManage, access, productHref, toolbar,
}: {
  companyId: string;
  canManage: boolean;
  /** *Akses*: the Super Admin's tab. */
  access: boolean;
  /** A product's page; `upload` opens its *Unggah* (*Perbaiki tabel*). */
  productHref: (productId: string, upload?: boolean) => string;
  /** The Super Admin's *Produk baru* and *Detail lengkap*, kept from the catalogue's page. */
  toolbar?: ReactNode;
}) {
  const t = useMessages(companyProductsMessages);
  const figures = useFigureLanguage();
  const wide = useMediaQuery('desktop');
  const [overview, setOverview] = useState<ProductDataOverview | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [tab, setTab] = useState<Tab>('products');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await readProductDataOverview(companyId));
      setError(null);
    } catch (err) {
      setError(toDisplayError(err));
    }
  }, [companyId]);
  useEffect(() => { void load(); }, [load]);

  const manage = canManage && (overview?.canManage ?? false);
  const rows = (overview?.products ?? []).filter((p) => p.lifecycle !== 'withdrawn');
  const open = overview?.openReports ?? 0;

  async function toggle(row: ProductDataRow, next: boolean) {
    if (!overview) return;
    setBusy(row.productId);
    const was = overview;
    setOverview({ ...overview, products: overview.products.map((p) => (p.productId === row.productId ? { ...p, offered: next } : p)) });
    try {
      await setProductOffered(companyId, row.productId, next);
      setError(null);
    } catch (err) {
      setOverview(was);
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }

  const tabs = [
    { id: 'products', label: t.tabs.products },
    ...(manage ? [{ id: 'reports', label: open > 0 ? t.tabs.reportsCount({ n: open }) : t.tabs.reports }] : []),
    ...(access ? [{ id: 'access', label: t.tabs.access }] : []),
  ];

  const switchOf = (row: ProductDataRow) => (
    <Switch
      id={`aktif-${row.productId}`}
      label={t.list.activeLabel({ product: row.name })}
      checked={row.offered !== false}
      disabled={!manage || busy === row.productId}
      onChange={(next) => { void toggle(row, next); }}
      phoneTarget
      tabletTarget
      labelHidden
    />
  );
  const cataloguePill = (row: ProductDataRow) => (row.catalogue === 'filled'
    ? <TonePill tone="green">{t.list.filled}</TonePill>
    : <TonePill tone="grey">{t.list.empty}</TonePill>);
  const tableCell = (row: ProductDataRow) => (row.table.effectiveFrom
    ? <span className="whitespace-nowrap">{formatCalendarDay(row.table.effectiveFrom, figures)}</span>
    : <TonePill tone="amber">{t.list.none}</TonePill>);
  const materialsCell = (row: ProductDataRow) => (row.materials && (row.materials.illustration || row.materials.benefits > 0)
    ? <span>{t.list.present}</span>
    : <TonePill tone="amber">{t.list.none}</TonePill>);

  return (
    <div data-company-products={companyId} className="flex flex-col gap-4">
      {toolbar}
      {error && (
        <div className="flex flex-col gap-2">
          <ErrorBanner {...error} />
          <Button variant="secondary" className="self-start" onClick={() => { void load(); }}>{t.retry}</Button>
        </div>
      )}
      <Segmented label={t.tabs.label} tabs={tabs} active={tab} onSelect={(id) => setTab(id as Tab)}>
        {(active) => (
          <div>
            {active === 'products' && (
              !overview ? (
                !error && <SkeletonTable caption={t.list.loading} columns={[t.list.columns.active, t.list.columns.product, t.list.columns.catalogue, t.list.columns.table, t.list.columns.materials]} />
              ) : rows.length === 0 ? (
                <div className="rounded-lg border border-card-edge bg-card"><EmptyState title={t.list.noProducts} /></div>
              ) : wide ? (
                <DataTable
                  caption={t.list.caption({ company: overview.company.name })}
                  columns={[
                    t.list.columns.active, t.list.columns.product, t.list.columns.catalogue, t.list.columns.table, t.list.columns.materials,
                    { label: t.list.columns.product, visuallyHidden: true },
                  ]}
                >
                  {rows.map((row) => (
                    <Row key={row.productId} data-row={row.code} className={cn(row.offered === false && 'text-muted')}>
                      <Cell className="w-20">{switchOf(row)}</Cell>
                      <Cell>
                        <span data-product-name="" className={cn('font-bold', row.offered === false ? 'text-muted' : 'text-navy')}>{row.name}</span>
                      </Cell>
                      <Cell>{cataloguePill(row)}</Cell>
                      <Cell>{tableCell(row)}</Cell>
                      <Cell>{materialsCell(row)}</Cell>
                      <Cell className="w-12 text-right">
                        <Link
                          href={productHref(row.productId)}
                          data-product-row={row.code}
                          aria-label={t.list.open({ product: row.name })}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-pill text-muted hover:bg-hover-row hover:text-navy"
                        >
                          <LineIcon name="chevronRight" className="h-5 w-5" />
                        </Link>
                      </Cell>
                    </Row>
                  ))}
                </DataTable>
              ) : (
                <ul aria-label={t.list.caption({ company: overview.company.name })} className="overflow-hidden rounded-lg bg-card [&>li+li]:border-t [&>li+li]:border-divider">
                  {rows.map((row) => (
                    <li key={row.productId} className="flex items-center gap-3 px-4 py-3">
                      {switchOf(row)}
                      <Link
                        href={productHref(row.productId)}
                        data-product-row={row.code}
                        aria-label={t.list.open({ product: row.name })}
                        className="flex min-h-12 min-w-0 flex-1 items-center gap-2"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className={cn('truncate text-row font-bold', row.offered === false ? 'text-muted' : 'text-navy')}>{row.name}</span>
                          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                            <span className="inline-flex items-center gap-1">{t.list.columns.catalogue} {cataloguePill(row)}</span>
                            <span className="inline-flex items-center gap-1">{t.list.columns.table} {tableCell(row)}</span>
                            <span className="inline-flex items-center gap-1">{t.list.columns.materials} {materialsCell(row)}</span>
                          </span>
                        </span>
                        <LineIcon name="chevronRight" className="h-5 w-5 shrink-0 text-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )
            )}
            {active === 'reports' && manage && (
              <ReportsTab companyId={companyId} onChanged={() => { void load(); }} fixHref={(productId) => productHref(productId, true)} />
            )}
            {active === 'access' && access && overview && (
              <AccessTab companyId={companyId} companyName={overview.company.name} />
            )}
          </div>
        )}
      </Segmented>
    </div>
  );
}
