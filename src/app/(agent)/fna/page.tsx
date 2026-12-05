'use client';

import { FnaStart } from '@/components/fna/fna-screens';
import { Page } from '@/components/page';
import { FNA_NAME } from '@/i18n/messages/proposal-flow';

/**
 * **`/fna` — *Financial Needs Analysis*, where to start** (P19.39-T1 AC-1; ADR-0298 §1; R8 *Update 27 Nov (fields +
 * entry)*): Lainnya › Aktivitas › *Financial Needs Analysis* opens *Mau mulai dari mana?* — ***Analisa untuk klien***
 * (3 langkah · hasil disimpan di lead → ① *Klien*) or ***Kalkulator alokasi*** (langsung hitung · tanpa pilih klien).
 * The name is always written in full (ADR-0290 §6).
 */
export default function FnaPage() {
  return (
    <Page title={FNA_NAME} permission="fna:read">
      <FnaStart />
    </Page>
  );
}
