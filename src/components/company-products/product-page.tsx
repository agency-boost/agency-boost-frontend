'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { Button, ButtonLink, ErrorBanner, Switch } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { SkeletonCards, SkeletonText } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { TonePill } from '@/components/ui/tone-pill';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { illustrationFileLink, setProductOffered } from '@/lib/company-products';
import { formatCalendarDay } from '@/lib/format';
import { readProductData, type ProductDataDetail } from '@/lib/product-data';

/**
 * **What the page draws only after a tap is fetched on it** (the bundle, 2026-11-30): *Isian & uji coba* — the template's
 * whole per-product setup, its four tabs, the proposal editor and the agent's card — and the two *Unggah* dialogs. Loaded
 * with the three blocks, they put `/kpm/data-produk` and the Super Admin's product page near 240 kB.
 */
const ProductDetail = dynamic(() => import('@/components/proposal-data/product-detail').then((m) => m.ProductDetail), {
  ssr: false,
  loading: () => <SkeletonText lines={6} />,
});
const PackageTry = dynamic(() => import('./package-try').then((m) => m.PackageTry), { ssr: false, loading: () => <SkeletonText lines={4} /> });
const UploadTableDialog = dynamic(() => import('./upload-table-dialog').then((m) => m.UploadTableDialog), { ssr: false });
const BenefitsDialog = dynamic(() => import('./benefits-dialog').then((m) => m.BenefitsDialog), { ssr: false });

/**
 * **One product's page** (P19.37-T1 AC-2, AC-3; ADR-0296 §1; R7; UI-257; the stop motion's C frames 2–7): the name and
 * its ***Aktif*** switch, then three blocks side by side from 1024px, stacked below:
 *
 * - ***Katalog & Sales attack plan*** — *Terisi* / *Belum*, and *Ubah*, which opens today's form, unchanged (the
 *   Super Admin's; `catalogueHref`).
 * - ***1 · Tabel premi*** — *Berlaku {date}* (*Baru* for one starting later), *Versi n · lama tersimpan*, or amber
 *   *Belum ada*; ***Unggah*** (`UploadTableDialog`); and ***Isian & uji coba*** — the per-product setup that stays: *Isian*,
 *   every version (*Tabel premi*), and *Uji coba*, which for a package table calls the agent's own calculation.
 * - ***2 · Ilustrasi & manfaat*** — the 3–5 bullets, the file *Ilustrasi manfaat*, and *Unggah* (`BenefitsDialog`).
 *
 * The same page for a holder of *Kelola data produk* (on *Data produk*); `canManage` is the caller's and the server's
 * together, and the API refuses the writes of anybody else.
 */
export function ProductPage({
  companyId, productId, companyName, back, canManage, catalogueHref, openUpload = false,
}: {
  companyId: string;
  productId: string;
  companyName: string;
  /** Back to the list: a link, or a button where the list is the same page (*Data produk*). */
  back: { href: string } | { onClick: () => void };
  canManage: boolean;
  /** Today's catalogue form, for the Super Admin; none for a holder of *Kelola data produk*. */
  catalogueHref?: string | null;
  /** *Perbaiki tabel* (from *Laporan agen*) opens *Unggah* at once. */
  openUpload?: boolean;
}) {
  const t = useMessages(companyProductsMessages);
  const figures = useFigureLanguage();
  const id = useId();
  const [detail, setDetail] = useState<ProductDataDetail | null | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingBenefits, setEditingBenefits] = useState(false);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    try {
      setDetail(await readProductData(companyId, productId));
      setError(null);
    } catch (err) {
      const shown = toDisplayError(err);
      if (shown.code === 'NOT_FOUND') setDetail(null);
      else setError(shown);
    }
  }, [companyId, productId]);
  useEffect(() => { void load(); }, [load]);

  const manage = canManage && (detail?.canManage ?? false);
  useEffect(() => {
    if (openUpload && manage) setUploading(true);
  }, [openUpload, manage]);

  const backControl = 'href' in back ? (
    <Link href={back.href} className="inline-flex min-h-10 items-center gap-1 text-md font-semibold text-muted hover:text-navy">
      <LineIcon name="chevronLeft" className="h-4 w-4" />
      {t.page.back({ company: companyName })}
    </Link>
  ) : (
    <Button variant="inline" className="gap-1 text-muted" onClick={back.onClick}>
      <LineIcon name="chevronLeft" className="h-4 w-4" />
      {t.page.back({ company: companyName })}
    </Button>
  );

  if (detail === null) return <div className="flex flex-col gap-3">{backControl}<p className="rounded-lg bg-card p-4 text-md text-navy">{t.page.notFound}</p></div>;
  if (!detail) {
    return (
      <div className="flex flex-col gap-3">
        {backControl}
        {error ? <ErrorBanner {...error} /> : <SkeletonCards count={3} label={t.page.loading} />}
      </div>
    );
  }

  const product = detail.product;
  const offered = product.offered !== false;
  const shownVersion = detail.scheduled ?? detail.inForce;
  const activated = detail.versions.filter((v) => v.activatedAt !== null);
  const packageInForce = detail.inForce?.format === 'package';
  const benefits = product.keyBenefits ?? [];

  async function toggle(next: boolean) {
    setBusy(true);
    try {
      await setProductOffered(companyId, productId, next);
      await load();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  }

  async function openFile() {
    try {
      const { url } = await illustrationFileLink(companyId, productId);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      setError(toDisplayError(err));
    }
  }

  return (
    <div data-product-page={productId} className="flex flex-col gap-4 lg:max-w-5xl">
      <div>{backControl}</div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={`${id}-name`} className="font-display text-xl font-bold text-navy">{product.name}</h2>
        <Switch
          id={`${id}-aktif`}
          label={t.list.activeLabel({ product: product.name })}
          checked={offered}
          disabled={!manage || busy}
          onChange={(next) => { void toggle(next); }}
          phoneTarget
          tabletTarget
          labelHidden
        />
        <span aria-hidden="true" className="text-md text-muted">{t.page.active}</span>
      </div>
      {error && <ErrorBanner {...error} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Block title={t.page.catalogue} line={t.page.catalogueLine}>
          <div>
            {product.catalogue === 'filled'
              ? <TonePill tone="green">{t.list.filled}</TonePill>
              : <TonePill tone="grey">{t.list.empty}</TonePill>}
          </div>
          {catalogueHref && (
            <ButtonLink variant="secondary" href={catalogueHref} className="mt-auto self-start">{t.page.edit}</ButtonLink>
          )}
        </Block>

        <Block title={t.page.table} line={t.page.tableLine}>
          {shownVersion ? (
            <div>
              <p className="flex flex-wrap items-center gap-2 font-bold text-navy">
                {t.page.inForce({ date: formatCalendarDay(shownVersion.effectiveFrom, figures) })}
                {detail.scheduled && <TonePill tone="green">{t.page.newPill}</TonePill>}
              </p>
              <p className="text-sm text-muted">
                {activated.length > 1 ? t.page.versionKept({ n: shownVersion.version }) : t.page.version({ n: shownVersion.version })}
              </p>
            </div>
          ) : (
            <div><TonePill tone="amber">{t.list.none}</TonePill></div>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-2">
            {manage && (
              <Button variant="secondary" className="gap-1" onClick={() => setUploading(true)}>
                <LineIcon name="upload" className="h-4 w-4" />
                {t.page.upload}
              </Button>
            )}
            <Button variant="inline" className="text-primary-ink" aria-expanded={setup} onClick={() => setSetup((v) => !v)}>
              {setup ? t.page.setupClose : t.page.setup}
            </Button>
          </div>
        </Block>

        <Block title={t.page.materials} line={t.page.materialsLine}>
          {benefits.length > 0 ? (
            <ul className="list-disc pl-5 text-md text-navy marker:text-primary">
              {benefits.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          ) : (
            <div><TonePill tone="amber">{t.list.none}</TonePill></div>
          )}
          {product.illustration && (
            <Button variant="inline" className="self-start gap-1 text-primary-ink" onClick={() => { void openFile(); }}>
              <LineIcon name="document" className="h-4 w-4" />
              {t.page.illustrationFile}
            </Button>
          )}
          {manage && (
            <Button variant="secondary" className="mt-auto self-start gap-1" onClick={() => setEditingBenefits(true)}>
              <LineIcon name="upload" className="h-4 w-4" />
              {t.page.upload}
            </Button>
          )}
        </Block>
      </div>

      {setup && (
        <div className="rounded-lg bg-card p-4">
          <ProductDetail
            companyId={companyId}
            productId={productId}
            name={product.name}
            canManage={manage}
            onBack={() => setSetup(false)}
            tabs={['isian', 'table', 'try']}
            tryPanel={packageInForce ? <PackageTry productId={productId} /> : undefined}
          />
        </div>
      )}

      {uploading && (
        <UploadTableDialog
          companyId={companyId}
          productId={productId}
          productName={product.name}
          onClose={() => setUploading(false)}
          onApplied={(version) => {
            setUploading(false);
            show(t.upload.applied({ product: product.name, date: formatCalendarDay(version.effectiveFrom, figures) }));
            void load();
          }}
        />
      )}
      {editingBenefits && (
        <BenefitsDialog
          companyId={companyId}
          productId={productId}
          productName={product.name}
          benefits={benefits}
          fileLabel={product.illustration?.label ?? null}
          onClose={() => setEditingBenefits(false)}
          onSaved={() => {
            setEditingBenefits(false);
            show(t.benefits.saved({ product: product.name }));
            void load();
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}

/** One of the three blocks: its title, one grey line, and what it holds. */
function Block({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <section className="flex min-h-48 flex-col gap-3 rounded-lg bg-card p-4">
      <div>
        <h3 className="font-bold text-navy">{title}</h3>
        <p className="text-sm text-muted">{line}</p>
      </div>
      {children}
    </section>
  );
}
