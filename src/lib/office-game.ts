import { api } from './api-client';

/**
 * ***Kantor Agency Saya*** — the office game (owner, 24 Dec 2026; prototype v3 in
 * `AGENCYBOOST/tasks/feat-game-kantor`): every point is also a Boost Coin, and coins build the reader's office and buy
 * its decorations.
 *
 * **The server decides every number**: the coins, the stage costs, the condition, the upkeep, the decorations' prices
 * and when they unlock. Nothing here re-declares one — they come with the answer.
 *
 * Each interface is spelled out with named nested types, so `contract.spec.ts` can read its fields against
 * `backend/openapi.json`.
 */

export type OfficeCondition = 'clean' | 'dusty' | 'dirty' | 'broken';

export interface OfficeStage {
  code: string;
  name: string;
  /** Coins that build it from the stage before. */
  cost: number;
}

export interface OfficeDeco {
  code: string;
  name: string;
  price: number;
  /** The stage (0–4) the office must have reached this year. */
  min: number;
}

export interface OfficeDrop {
  /** The stage it fell from. */
  from: number;
  on: string;
}

/** `GET /gamification/office`. */
export interface OfficeGame {
  year: number;
  started: boolean;
  coins: number;
  points: number;
  stage: number;
  best: number;
  built: number;
  /** Coins to build the next stage; `null` once the *Kantor Pusat* stands. */
  cost: number | null;
  step: number;
  condition: OfficeCondition;
  idleDays: number;
  daysToDrop: number | null;
  dropped: OfficeDrop | null;
  owned: string[];
  stages: OfficeStage[];
  decos: OfficeDeco[];
  starter: number;
  returnBonus: number;
}

/** What *Mulai*, *Bangun* and *Beli* answer. */
export interface OfficeTap extends OfficeGame {
  used: number;
  leveledUp: boolean;
}

// Each path written out in its call, where the API consumer gate reads it.

export const readOffice = () => api<OfficeGame>('/gamification/office');

export const startOffice = () => api<OfficeTap>('/gamification/office/start', { method: 'POST', body: {} });

export const buildOffice = () => api<OfficeTap>('/gamification/office/build', { method: 'POST', body: {} });

export const buyOfficeDeco = (deco: string) =>
  api<OfficeTap>('/gamification/office/decos', { method: 'POST', body: { deco } });

/** *Kantor Agency Saya*'s address. */
export const OFFICE_HREF = '/office';
