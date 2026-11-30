'use client';

import { Suspense, use } from 'react';
import { ProductPage } from '@/components/company-products/product-page';
import { CompanyFrame, useCompany, useCompanyName } from '@/components/kpm-template/company-frame';
import { productCatalogueHref, productsHref } from '@/lib/template-sections';
import { useCan } from '@/lib/session';
import { useQuery } from '@/lib/use-query';

/**
 * **One product's page** (`/admin/companies/[companyId]/products/[productId]`; P19.37-T1 AC-2, AC-3; ADR-0296 §1; R7;
 * UI-257): *Aktif*, *Katalog & Sales attack plan* (*Ubah* opens today's form at `…/catalogue`, unchanged), *1 · Tabel
 * premi* (*Unggah*, versions kept, *Isian & uji coba*) and *2 · Ilustrasi & manfaat*. `?upload=1` opens *Unggah* at once —
 * *Laporan agen*'s *Perbaiki tabel*. Super Admin (`product_data:read`; the writes `product_data:manage`); the same page for
 * a holder of *Kelola data produk* is on *Data produk*.
 */
export default function CompanyProductPage({ params }: { params: Promise<{ companyId: string; productId: string }> }) {
  const { companyId, productId } = use(params);
  const company = useCompany(companyId);
  const name = useCompanyName(company);
  return (
    <CompanyFrame companyId={companyId} company={company} permission="product_data:read" active="products">
      {/* `useSearchParams` needs a boundary (`lib/use-query.ts`). */}
      <Suspense fallback={null}>
        <Page companyId={companyId} productId={productId} companyName={name} />
      </Suspense>
    </CompanyFrame>
  );
}

function Page({ companyId, productId, companyName }: { companyId: string; productId: string; companyName: string }) {
  const canManage = useCan('product_data:manage');
  const canEditCatalogue = useCan('product_catalog:crud');
  const query = useQuery();
  return (
    <ProductPage
      companyId={companyId}
      productId={productId}
      companyName={companyName}
      back={{ href: productsHref(companyId) }}
      canManage={canManage}
      catalogueHref={canEditCatalogue ? productCatalogueHref(companyId, productId) : null}
      openUpload={query.upload === '1'}
    />
  );
}
