'use client';

import { api } from './api-client';
import type { RateTableView } from './product-data';

/**
 * **A company's product page** (P19.37; ADR-0296; R7; `functional/proposal.md`, *The product page*): *Aktif*, a premium
 * table in the package's long format (*Unggah* → *lama → baru* → *Terapkan*), *Ilustrasi & manfaat*, *Laporan agen*, and
 * the premium calculation the sales tools and *Uji coba* call. Every route checks who may read and who may manage the
 * company on its own, so what a screen hides is never the control.
 */

export type PremiumTableKind = 'up_options' | 'plans' | 'fixed_premium';
export type PremiumFrequency = 'monthly' | 'quarterly' | 'semiannual' | 'annual';
export const PREMIUM_FREQUENCIES: readonly PremiumFrequency[] = ['monthly', 'quarterly', 'semiannual', 'annual'];

/** A package version in one line. */
export interface PackageSummary {
  kind: PremiumTableKind;
  rows: number;
  variants: string[];
  plans: string[];
  options: string[];
  /** UP columns, minor units. */
  ups: number[];
  ages: { min: number; max: number };
  terms: string[];
  genders: ('male' | 'female')[];
  smokerRated: boolean;
  frequencies: PremiumFrequency[];
  fixedPremiumMinor: number | null;
}

export interface PackageSample {
  gender: 'male' | 'female';
  age: number;
  smoker: boolean | null;
  variant: string | null;
  plan: string | null;
  option: string | null;
  upMinor: number | null;
  payTerm: string | null;
  frequency: PremiumFrequency | null;
  oldMinor: number | null;
  newMinor: number;
}

export type PackageQuestionKey = 'monthly' | 'quarterly' | 'semiannual' | 'payTerm' | 'fixedPremiumFrequency' | 'smokerSame' | 'productName';

export interface PackageQuestion {
  key: PackageQuestionKey;
  facts: Record<string, string | number>;
}

/** ***Baca file***'s answer. */
export interface PremiumImportPreview {
  rateTableId: string;
  version: number;
  effectiveFrom: string;
  fileName: string;
  product: { id: string; name: string; fileName: string };
  kind: PremiumTableKind;
  summary: PackageSummary;
  old: { id: string; version: number; effectiveFrom: string; format: 'template' | 'package'; summary: PackageSummary | null } | null;
  samples: PackageSample[];
  diff: { same: number; changed: number; added: number; removed: number } | null;
  questions: PackageQuestion[];
}

export type FrequencyAnswer = 'none' | { divideBy: number } | { factor: number };

/** The answers *Terapkan* sends, one per question. */
export interface PackageAnswers {
  monthly?: FrequencyAnswer;
  quarterly?: FrequencyAnswer;
  semiannual?: FrequencyAnswer;
  payTerm?: number | 'none';
  fixedPremiumFrequency?: 'monthly' | 'annual' | 'none';
  smokerSame?: 'yes' | 'no';
  productName?: 'yes' | 'no';
}

/** `POST …/products/:productId/premium-tables`: *Unggah* — the file read and kept as a draft. */
export function uploadPremiumTable(companyId: string, productId: string, file: File, effectiveFrom: string): Promise<PremiumImportPreview> {
  const form = new FormData();
  form.append('file', file);
  form.append('effectiveFrom', effectiveFrom);
  return api<PremiumImportPreview>(`/product-data/companies/${encodeURIComponent(companyId)}/products/${encodeURIComponent(productId)}/premium-tables`, { method: 'POST', body: form });
}

/** `POST …/premium-tables/:rateTableId/apply`: *Terapkan*. */
export const applyPremiumTable = (companyId: string, rateTableId: string, answers: PackageAnswers) =>
  api<RateTableView>(`/product-data/companies/${encodeURIComponent(companyId)}/premium-tables/${encodeURIComponent(rateTableId)}/apply`, { method: 'POST', body: { answers } });

/** `PUT …/products/:productId/offered`: *Aktif*. */
export const setProductOffered = (companyId: string, productId: string, offered: boolean) =>
  api<{ productId: string; offered: boolean }>(`/product-data/companies/${encodeURIComponent(companyId)}/products/${encodeURIComponent(productId)}/offered`, { method: 'PUT', body: { offered } });

/** `PUT …/products/:productId/key-benefits`: *Ilustrasi & manfaat*'s bullets. */
export const setKeyBenefits = (companyId: string, productId: string, benefits: string[]) =>
  api<{ productId: string; keyBenefits: string[] }>(`/product-data/companies/${encodeURIComponent(companyId)}/products/${encodeURIComponent(productId)}/key-benefits`, { method: 'PUT', body: { benefits } });

/** `POST …/products/:productId/illustration-file`: the PDF kept as *Ilustrasi manfaat*. */
export function uploadIllustrationFile(companyId: string, productId: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<{ productId: string; illustration: { label: string; bytes: number } }>(
    `/product-data/companies/${encodeURIComponent(companyId)}/products/${encodeURIComponent(productId)}/illustration-file`, { method: 'POST', body: form },
  );
}

/** `GET …/products/:productId/illustration-file`: a short-lived link to *Ilustrasi manfaat*. */
export const illustrationFileLink = (companyId: string, productId: string) =>
  api<{ url: string }>(`/product-data/companies/${encodeURIComponent(companyId)}/products/${encodeURIComponent(productId)}/illustration-file`);

export type PremiumReportStatus = 'open' | 'correct' | 'fix';

/** One *Laporan agen* row. */
export interface PremiumReport {
  id: string;
  product: { id: string; name: string };
  rateTable: { id: string; version: number | null } | null;
  agent: { membershipId: string; name: string | null };
  kpm: { id: string; code: string | null; name: string | null };
  inputs: {
    variant: string | null; plan: string | null; option: string | null; age: number; gender: 'male' | 'female';
    smoker: boolean | null; upMinor: number | null; payTerm: string | null; frequency: string | null;
  };
  appPremiumMinor: number | null;
  officialPremiumMinor: number;
  currency: string;
  hasPhoto: boolean;
  status: PremiumReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: { id: string; name: string | null } | null;
}

/** `GET …/premium-reports`: *Laporan agen*, the open ones counted. */
export const readPremiumReports = (companyId: string) =>
  api<{ openCount: number; reports: PremiumReport[] }>(`/product-data/companies/${encodeURIComponent(companyId)}/premium-reports`);

/** `POST …/premium-reports/:reportId/resolve`: *Sudah benar* or *Perbaiki tabel*. */
export const resolvePremiumReport = (companyId: string, reportId: string, resolution: 'correct' | 'fix') =>
  api<PremiumReport>(`/product-data/companies/${encodeURIComponent(companyId)}/premium-reports/${encodeURIComponent(reportId)}/resolve`, { method: 'POST', body: { resolution } });

/** `GET …/premium-reports/:reportId/photo`: *Lihat*. */
export const premiumReportPhoto = (companyId: string, reportId: string) =>
  api<{ url: string }>(`/product-data/companies/${encodeURIComponent(companyId)}/premium-reports/${encodeURIComponent(reportId)}/photo`);

/** What `POST /premiums/calculate` takes (ADR-0296 §5). */
export interface PremiumQuoteRequest {
  productId: string;
  rateTableId?: string | null;
  variant?: string | null;
  plan?: string | null;
  option?: string | null;
  age: number;
  gender: 'male' | 'female';
  smoker?: boolean | null;
  upMinor?: number | null;
  payTerm?: string | null;
  frequency?: PremiumFrequency | null;
}

export interface QuoteChoice<T> { value: T; available: boolean }

/** What it answers: the premium, the version, and every choice with what is available. */
export interface PremiumQuote {
  state: 'ok' | 'needs_choice' | 'no_table' | 'age_outside' | 'up_not_in_table' | 'combination_missing' | 'term_unavailable' | 'frequency_unavailable';
  productId: string;
  table: { id: string; version: number; effectiveFrom: string } | null;
  reason?: 'none' | 'template';
  missing?: 'variant' | 'plan' | 'option' | 'up' | 'payTerm' | 'frequency' | null;
  kind?: PremiumTableKind;
  premiumMinor?: number | null;
  annualPremiumMinor?: number | null;
  upMinor?: number | null;
  variant?: string | null;
  plan?: string | null;
  option?: string | null;
  payTerm?: string | null;
  frequency?: PremiumFrequency | null;
  smokerRated?: boolean;
  ages?: { min: number; max: number };
  choices?: {
    variants: QuoteChoice<string>[];
    plans: QuoteChoice<string>[];
    options: QuoteChoice<string>[];
    ups: QuoteChoice<number>[];
    payTerms: { key: string; years: number | null; toAge: number | null; available: boolean }[];
    frequencies: QuoteChoice<PremiumFrequency>[];
  };
}

/** `POST /premiums/calculate`. */
export const calculatePremium = (body: PremiumQuoteRequest) =>
  api<PremiumQuote>('/premiums/calculate', { method: 'POST', body });

/** **A pay term's words**: *10 th*, *s.d. usia 60*. */
export function termLabel(key: string, words: { years: (n: number) => string; toAge: (n: number) => string }): string {
  const to = /^to(\d+)$/.exec(key);
  return to ? words.toAge(Number(to[1])) : words.years(Number(key));
}
