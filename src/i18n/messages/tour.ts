import { defineMessages, type MessagesOf } from '@/i18n/catalogue';
import { kept } from '@/i18n/kept';
import type { TourStep } from '@/lib/home';

/**
 * **The welcome tour, in words** (P19.36-T2; ADR-0295 §5; the 24 Nov brief R10, UI-237; stop motion A, B).
 *
 * **The Indonesian is the brief's and the stop motion's, verbatim**: *Selamat datang di tim {leader}*, *Siapkan 5 hal,
 * ±5 menit.*, *Mulai*, *Nanti*, *Langkah n dari 5 · {where}*, *Lewati*, *Lanjut ›*, *Lainnya › Goal Setting*, *Menu
 * bawah › Activity*, *Lainnya › Leads*, *Menu bawah › Calendar*, *Home › 90-Day Activation*, *Selesai* and *Selesai!
 * Stefan bisa melihat progres Anda.* — with **the member's own count** in place of the 5 where they have four steps
 * (OD-543), and the laptop's sidebar in place of the phone's menus from 1024px (OD-544). Page names kept (§A).
 * English is ours.
 */
/**
 * *Home › 90-Day Activation*: two kept page names (§A), the same in both languages — held once, outside them, so the
 * catalogue's two trees hold only words that are each language's own.
 */
export const ACTIVATION_WHERE = `${kept('Home')} › ${kept('90-Day Activation')}`;

/** Where a tour step's page lives: the language's own path, or *Home › 90-Day Activation* in either. */
export function tourWhere(where: Record<Exclude<TourStep, 'activation'>, string>, code: TourStep): string {
  return code === 'activation' ? ACTIVATION_WHERE : where[code];
}

const en = {
  /** The popup (R10; stop motion A, *welcome*). */
  welcome: ({ leader }: { leader: string }) => `Welcome to ${leader}’s team`,
  prepare: ({ n }: { n: number }) => `Set up ${n} things, ±5 minutes.`,
  start: 'Start',
  later: 'Later',
  /** The guide bar (R10; stop motion B). */
  guide: 'Welcome tour',
  step: ({ n, total }: { n: number; total: number }) => `Step ${n} of ${total}`,
  skip: 'Skip',
  next: 'Next ›',
  /** The last step's button: the stop motion's *Selesai*. */
  finish: 'Done',
  /** Where each page lives, on a phone and a tablet (the bottom bar and *Lainnya*). */
  wherePhone: {
    goal: `More › ${kept('Goal Setting')}`,
    activity: `Bottom menu › ${kept('Activity')}`,
    leads: `More › ${kept('Leads')}`,
    calendar: `Bottom menu › ${kept('Calendar')}`,
  } satisfies Record<Exclude<TourStep, 'activation'>, string>,
  /** … and from 1024px, where the sidebar stands in for both (OD-544). */
  whereLaptop: {
    goal: `Sidebar › Me › ${kept('Goal Setting')}`,
    activity: `Sidebar › ${kept('Activity')}`,
    leads: `Sidebar › Me › ${kept('Leads')}`,
    calendar: `Sidebar › ${kept('Calendar')}`,
  } satisfies Record<Exclude<TourStep, 'activation'>, string>,
  /** The toast after the last step (stop motion B, *obHome*). */
  done: ({ leader }: { leader: string }) => `Done! ${leader} can see your progress.`,
  /** Home's strip after *Nanti* (UI-237: *"Nanti reopens it from Home"*). */
  resume: ({ n }: { n: number }) => `Set up ${n} things, ±5 minutes`,
  resumeStart: 'Start ›',
};

const id: MessagesOf<typeof en> = {
  welcome: ({ leader }) => `Selamat datang di tim ${leader}`,
  prepare: ({ n }) => `Siapkan ${n} hal, ±5 menit.`,
  start: 'Mulai',
  later: 'Nanti',
  guide: 'Tur perkenalan',
  step: ({ n, total }) => `Langkah ${n} dari ${total}`,
  skip: 'Lewati',
  next: 'Lanjut ›',
  finish: 'Selesai',
  wherePhone: {
    goal: `Lainnya › ${kept('Goal Setting')}`,
    activity: `Menu bawah › ${kept('Activity')}`,
    leads: `Lainnya › ${kept('Leads')}`,
    calendar: `Menu bawah › ${kept('Calendar')}`,
  },
  whereLaptop: {
    goal: `Menu samping › Saya › ${kept('Goal Setting')}`,
    activity: `Menu samping › ${kept('Activity')}`,
    leads: `Menu samping › Saya › ${kept('Leads')}`,
    calendar: `Menu samping › ${kept('Calendar')}`,
  },
  done: ({ leader }) => `Selesai! ${leader} bisa melihat progres Anda.`,
  resume: ({ n }) => `Siapkan ${n} hal, ±5 menit`,
  resumeStart: 'Mulai ›',
};

export const tourMessages = defineMessages({ en, id });
