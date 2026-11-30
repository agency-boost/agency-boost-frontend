'use client';

import { useRouter } from 'next/navigation';
import { use, useId, useState, type FormEvent } from 'react';
import { CompanyProductsScreen } from '@/components/company-products/products-screen';
import { CompanyFrame, useCompany } from '@/components/kpm-template/company-frame';
import { Button, ButtonLink, ErrorBanner, Field, Select, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Modal } from '@/components/ui/modal';
import { type Product } from '@/lib/admin';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { createProductDraft } from '@/lib/companies-console';
import { useCan } from '@/lib/session';
import { productDetailsHref, productHref } from '@/lib/template-sections';
import { useMessages } from '@/i18n/language-provider';
import { adminCompaniesConsoleMessages } from '@/i18n/messages/admin-companies-console';

const CATEGORIES = ['life', 'health', 'ci', 'education', 'investment'] as const;
type Category = (typeof CATEGORIES)[number];
/** The server's code rule (`CreateProductDto.code`). */
const CODE = /^[A-Za-z][A-Za-z0-9_]*$/;

/**
 * **A company's page, tab *Produk*** (`/admin/companies/[companyId]/products`; *since 2026-11-29, P19.37-T1 AC-1, ADR-0296
 * §1, R7, UI-257: **one page** — it replaces the catalogue's cards and the separate *Tabel premi* page*; P19.23-T4 AC-3,
 * ADR-0278 §4 before): tabs ***Produk · Laporan agen · Akses***, one row per product — the ***Aktif*** switch, *Katalog &
 * attack plan*, *Tabel premi*, *Ilustrasi & manfaat*, › to the product's page (`CompanyProductsScreen`).
 *
 * Kept from the catalogue's page, as the product owner asked for them first (P19.23): ***+ Produk baru*** — a product
 * released to nobody (`POST …/products/drafts`), then its page — and ***Detail lengkap***, the full editor (OD-423).
 * Super Admin only (`product_catalog:crud`); *Laporan agen* and *Akses* are the Super Admin's too.
 */
export default function CompanyProductsPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = use(params);
  const t = useMessages(adminCompaniesConsoleMessages);
  const router = useRouter();
  const company = useCompany(companyId);
  const canManage = useCan('product_data:manage');
  const access = useCan('product_data_grant:read');
  const [adding, setAdding] = useState(false);

  return (
    <CompanyFrame companyId={companyId} company={company} permission="product_catalog:crud" active="products">
      <CompanyProductsScreen
        companyId={companyId}
        canManage={canManage}
        access={access}
        productHref={(productId, upload) => productHref(companyId, productId, upload)}
        toolbar={(
          <div className="flex gap-2 max-md:flex-col md:justify-end">
            <ButtonLink variant="secondary" href={productDetailsHref(companyId)} className="gap-1 max-md:w-full">
              <LineIcon name="grid" className="h-4 w-4" />
              {t.products.details}
            </ButtonLink>
            <Button className="gap-1 max-md:w-full" onClick={() => setAdding(true)}>
              <LineIcon name="plus" className="h-4 w-4" />
              {t.products.add}
            </Button>
          </div>
        )}
      />
      {adding && (
        <NewProductDialog
          companyId={companyId}
          onClose={() => setAdding(false)}
          onCreated={(id) => { setAdding(false); router.push(productHref(companyId, id)); }}
        />
      )}
    </CompanyFrame>
  );
}

/** ***+ Produk baru***: the code (typed once), the name, the category and the type; released to no KPM yet. */
function NewProductDialog({
  companyId, onClose, onCreated,
}: { companyId: string; onClose: () => void; onCreated: (productId: string) => void }) {
  const t = useMessages(adminCompaniesConsoleMessages);
  const formId = useId();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('life');
  const [channel, setChannel] = useState<Product['channel']>('conventional');
  const [pressed, setPressed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const codeError = pressed && !CODE.test(code.trim()) ? t.setup.required : undefined;
  const nameError = pressed && !name.trim() ? t.setup.required : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPressed(true);
    if (!CODE.test(code.trim()) || !name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const made = await createProductDraft(companyId, { code: code.trim().toUpperCase(), name: name.trim(), category, channel });
      onCreated(made.id);
    } catch (err) {
      setError(toDisplayError(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={t.products.newTitle}
      placement="responsive"
      handle
      closeLabel={t.setup.close}
      onClose={onClose}
      footer={<Button type="submit" form={formId} disabled={busy} className="w-full">{busy ? t.products.saving : t.products.create}</Button>}
    >
      <form id={formId} onSubmit={(e) => { void submit(e); }} className="flex flex-col gap-4" noValidate>
        {error && <ErrorBanner {...error} />}
        <Field label={t.products.code} htmlFor={`${formId}-code`} hint={t.products.codeHint} error={codeError}>
          <TextInput id={`${formId}-code`} maxLength={60} value={code} invalid={Boolean(codeError)} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <Field label={t.info.name} htmlFor={`${formId}-name`} error={nameError}>
          <TextInput id={`${formId}-name`} maxLength={200} value={name} invalid={Boolean(nameError)} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.info.category} htmlFor={`${formId}-category`}>
          <Select id={`${formId}-category`} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t.products.categories[c]}</option>)}
          </Select>
        </Field>
        <Field label={t.info.channel} htmlFor={`${formId}-channel`}>
          <Select id={`${formId}-channel`} value={channel} onChange={(e) => setChannel(e.target.value as Product['channel'])}>
            <option value="conventional">{t.products.channels.conventional}</option>
            <option value="syariah">{t.products.channels.syariah}</option>
          </Select>
        </Field>
      </form>
    </Modal>
  );
}
