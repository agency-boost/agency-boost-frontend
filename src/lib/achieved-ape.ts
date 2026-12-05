/**
 * **`ACHIEVED_APE`** (P19.33-T1; R3 of 24 November 2026, UI-225; ADR-0292 §1): the one *achieved* number the API answers
 * for a member's period on Goal Setting (`GET /goals/:period`), the Personal Summary (`GET /summary`) and the Unit
 * Dashboard (`GET /unit/dashboard`), and its label. The screens print it; none works it out.
 */
export interface AchievedApe {
  /** IDR sen, never `null`: 0 with nothing typed and nothing uploaded (*Rp 0 / 120 Jt*). */
  minor: number;
  /** `own` *Angka Anda* — the member's own number; `uploaded` *Diunggah* — the office's upload. */
  source: 'own' | 'uploaded';
  /** The office holds production for the period. `false` is the grey *belum diunggah* tag. */
  uploaded: boolean;
  /** The member's own number over an upload: *Diubah oleh Anda* and *↺ Pakai otomatis*. */
  edited: boolean;
}
