'use client';

import { useState } from 'react';
import { Boost, BOOST_QUOTE_POSES } from '@/components/boost';
import { useMessages } from '@/i18n/language-provider';
import { homeMessages } from '@/i18n/messages/home';
import { cn } from '@/lib/cn';
import type { HomeQuote, HomeQuoteText } from '@/lib/home';

/**
 * **The quote of the day** (UI-100, UI-102): its own navy card — Boost on the left (64px wide, 72px on a desktop), the
 * quote in white italic 15px (16px on a desktop) between large orange “ ” marks, line height 1.5, and the person's
 * name in 12px muted, not italic, with no dash.
 *
 * **The name never sits on the quote** (the owner): it floats right after the closing mark with a 12px left margin, so
 * it shares the last line when it fits and drops to its own line, at the right, when it does not.
 *
 * The quote is **content**, shown in the language it was said in whatever the reader's, so the paragraph carries its
 * own `lang`: Indonesian for the three the owner wrote in it (Ki Hajar Dewantara's is Javanese, read in the Indonesian
 * voice), English for the rest — so a screen reader reads each in its own voice. The pose is the server's, by the
 * office's day.
 *
 * *Changed 2026-11-30 (P19.36-T1 AC-1; UI-244 (24 Nov); ADR-0295 §2):* **the card is one button** — a tap turns to the
 * next of the 20 approved quotes (the server's list, `GET /home`'s `quotes`), fading in, Boost in his next pose. The
 * card's look is unchanged (the brief's *Don't change*).
 */
export function HomeQuoteCard({ quote, quotes = [], className }: { quote: HomeQuote; quotes?: readonly HomeQuoteText[]; className?: string }) {
  const t = useMessages(homeMessages);
  /*
   * **A tap turns to the next quote** (P19.36-T1 AC-1; UI-244 (24 Nov)): the next of the 20 approved, in the owner's
   * order, fading in over ~0.6 s, and Boost in his next pose. No page, no popup; nothing kept — the next day, and the
   * next visit, start from the quote of the day. `taps` is how far past it the reader has turned.
   */
  const [taps, setTaps] = useState(0);
  const turns = quotes.length > 1;
  const shown = turns && taps > 0 ? quotes[(quote.index + taps) % quotes.length] : quote;
  const start = Math.max(0, BOOST_QUOTE_POSES.indexOf(quote.pose));
  const pose = BOOST_QUOTE_POSES[(start + taps) % BOOST_QUOTE_POSES.length];
  // Phrasing content alone, so the card can be one button (a `<blockquote>` or a `<p>` cannot sit inside one).
  const body = (
    <>
      <Boost pose={pose} size={64} className="h-auto lg:w-[72px]" />
      <span
        key={taps}
        data-quote-text=""
        lang={languageOf(shown.text)}
        className={cn('block min-w-0 flex-1 text-[0.9375rem] italic leading-normal text-secondary-contrast lg:text-md', taps > 0 && 'ab-quote-up')}
      >
        <Mark>{'“'}</Mark>
        {shown.text}
        <Mark>{'”'}</Mark>
        <cite className="float-right ml-3 whitespace-nowrap text-xs not-italic leading-6 text-secondary-muted">
          {shown.person}
        </cite>
      </span>
    </>
  );
  return (
    <figure
      data-home-quote=""
      aria-label={t.quoteLabel({ person: shown.person })}
      className={cn('m-0 rounded-lg bg-secondary', className)}
    >
      {turns ? (
        <button
          key={taps}
          type="button"
          data-quote-next=""
          aria-label={`${t.nextQuote}. ${t.quoteLabel({ person: shown.person })}`}
          onClick={() => setTaps((n) => n + 1)}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg py-2.5 pl-2 pr-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring',
            taps > 0 && 'ab-quote-fade',
          )}
        >
          {body}
        </button>
      ) : (
        <span className="flex items-center gap-2.5 py-2.5 pl-2 pr-4">{body}</span>
      )}
    </figure>
  );
}

/** A large orange quotation mark, sitting on the line without opening it. */
function Mark({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="mx-0.5 align-[-0.6875rem] text-[1.875rem] font-extrabold not-italic leading-[0] text-primary-on-secondary">
      {children}
    </span>
  );
}

/**
 * The language a quote of the owner's list is written in: Soekarno's, Ki Hajar Dewantara's and R.A. Kartini's are
 * Indonesian (the second Javanese), the other seventeen English — known by their words.
 */
const INDONESIAN = /\b(cita-citamu|setinggi|langit|ngarsa|tuladha|terbitlah|terang|habis|gelap|gantungkan)\b/i;
export function languageOf(text: string): 'id' | 'en' {
  return INDONESIAN.test(text) ? 'id' : 'en';
}
