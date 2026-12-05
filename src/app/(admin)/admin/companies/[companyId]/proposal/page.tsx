import { redirect } from 'next/navigation';

/**
 * ***Proposal*, the separate *Tabel premi* page — replaced** (`/admin/companies/[companyId]/proposal`; *since 2026-11-29,
 * P19.37-T1 AC-1, ADR-0296 §1, R7: "one page — replaces the separate 'Produk' and 'Tabel premi' pages"*). Its premium
 * tables, *Isian* and *Uji coba* are on each product's page now; an address kept in a bookmark or an old link — *Perubahan
 * oleh pengelola*'s — lands on *Produk*.
 */
export default async function CompanyProposalPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  redirect(`/admin/companies/${encodeURIComponent(companyId)}/products`);
}
