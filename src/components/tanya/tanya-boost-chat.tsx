'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Boost } from '@/components/boost';
import { ErrorBanner } from '@/components/ui/field';
import { NavIcon } from '@/components/ui/nav-icon';
import { useMessages } from '@/i18n/language-provider';
import { tanyaBoostMessages } from '@/i18n/messages/tanya-boost';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { firstNameOf } from '@/lib/home';
import { useSession } from '@/lib/session';
import { askBoost, BOOST_QUESTION_MAX, emphasisOf, readBoostSuggestions, type BoostAnswer } from '@/lib/tanya-boost';

type Message = { id: number; from: 'me'; text: string } | { id: number; from: 'boost'; answer: BoostAnswer };

/** One answer line, its `**bold**` figures and `*italic*` examples drawn as such. */
function Line({ text }: { text: string }) {
  return (
    <span className="block">
      {emphasisOf(text).map((part, i) => (part.bold
        ? <b key={i} className="font-bold">{part.text}</b>
        : part.italic ? <i key={i}>{part.text}</i> : <span key={i}>{part.text}</span>))}
    </span>
  );
}

/** Boost's small round head beside an answer (the stop motion's `.bav`). */
function BoostHead() {
  return (
    <span aria-hidden="true" className="block h-[34px] w-[34px] shrink-0 overflow-hidden rounded-full bg-primary-50">
      <Boost pose="thinking" size={34} className="h-[34px] w-[34px] object-cover object-[50%_15%]" />
    </span>
  );
}

/**
 * ***Tanya Boost*, the chat** (P19.40-T3 AC-1, AC-2; ADR-0299 §5, §6; R10; UI-261 (26 Nov); the stop motion's section C):
 *
 * - **On open**: big Boost, waving (`ab-boost-wave`), *Halo RINA!*, *Mau tanya apa hari ini?*, and the three suggested
 *   questions for the reader's role (`GET /tanya/suggestions`), each a pill that asks it.
 * - **A question** (`POST /tanya`) shows at once on the right, navy; Boost's three dots type (`ab-typing-dot`) while the
 *   server answers; **the answer pops in** (`ab-pop-in`) on the left beside Boost's head, white, its lines with their bold
 *   figures, then **the source line** under a hairline — every answer has one — and, where it names a page, a link to it.
 * - The suggestions go once the first question is asked, as the stop motion draws it.
 * - **Nothing is kept**: the conversation lives in this page while it is open; the server stores nothing either.
 * - The input stays at the foot, 52px, *Ketik pertanyaan*, with the orange send button; a refusal — the limit of thirty
 *   questions in ten minutes, a question too long — is said in the reader's words above it.
 * - **For a screen reader**: the conversation is a `log` region, so each answer is read as it arrives; the dots are a
 *   `status` named *Boost sedang mengetik*. Motion stops for a reader who asked for less.
 */
export function TanyaBoostChat() {
  const t = useMessages(tanyaBoostMessages);
  const { me } = useSession();
  const inputId = useId();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const next = useRef(0);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    readBoostSuggestions().then((s) => { if (live) setSuggestions(s.suggestions); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, busy]);

  const ask = async (text: string) => {
    const asked = text.trim();
    if (asked === '' || busy) return;
    setError(null);
    setQuestion('');
    setMessages((m) => [...m, { id: (next.current += 1), from: 'me', text: asked }]);
    setBusy(true);
    try {
      const answer = await askBoost(asked);
      setMessages((m) => [...m, { id: (next.current += 1), from: 'boost', answer }]);
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(false);
    }
  };

  const name = firstNameOf(me?.user.fullName ?? '').toUpperCase();
  const fresh = messages.length === 0;

  return (
    <div data-tanya-boost="" className="mx-auto flex w-full max-w-2xl flex-col gap-3 max-lg:pb-28">
      {fresh && (
        <div className="ab-pop-in flex flex-col items-center py-2 text-center">
          <Boost pose="thinking" size={120} className="ab-boost-wave" />
          <p className="mt-1 text-xl font-extrabold text-navy">{t.hello({ name })}</p>
          <p className="text-md text-muted">{t.helloLine}</p>
        </div>
      )}
      {fresh && suggestions.length > 0 && (
        <ul aria-label={t.suggested} className="flex flex-col gap-1.5">
          {suggestions.map((s, i) => (
            <li key={s} className="ab-pop-in" style={{ animationDelay: `${i * 0.1}s` }}>
              <button
                type="button"
                onClick={() => void ask(s)}
                className="flex min-h-11 w-full items-center rounded-pill border-[1.5px] border-primary bg-card px-3.5 text-left text-md font-semibold text-primary-ink hover:bg-primary-50"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="log" aria-label={t.conversation} aria-live="polite" className="flex flex-col gap-2.5">
        {messages.map((m) => (m.from === 'me' ? (
          <p key={m.id} className="ab-pop-in m-0 ml-auto max-w-[84%] rounded-2xl rounded-br-sm bg-secondary px-3.5 py-2.5 text-md text-secondary-contrast">
            <span className="sr-only">{`${t.you}: `}</span>
            {m.text}
          </p>
        ) : (
          <div key={m.id} className="ab-pop-in flex items-end gap-2" data-boost-answer={m.answer.kind}>
            <BoostHead />
            <div className="max-w-[84%] rounded-2xl rounded-bl-sm bg-card px-3.5 py-2.5 text-md text-ink">
              <span className="sr-only">{`${t.boost}: `}</span>
              {m.answer.lines.map((line, i) => <Line key={i} text={line} />)}
              {m.answer.link && (
                <Link href={m.answer.link.href} className="mt-1.5 inline-flex min-h-11 items-center font-semibold text-secondary-ink underline">
                  {m.answer.link.label}
                </Link>
              )}
              <span className="mt-1.5 block border-t border-line pt-1.5 text-xs text-muted" data-boost-source="">
                <span className="sr-only">{`${t.source}: `}</span>
                {m.answer.source}
              </span>
            </div>
          </div>
        )))}
        {busy && (
          <div className="flex items-end gap-2">
            <BoostHead />
            <span role="status" aria-label={t.typing} className="inline-flex gap-1 rounded-2xl rounded-bl-sm bg-card px-3.5 py-3">
              {[0, 1, 2].map((i) => (
                <i key={i} aria-hidden="true" className="ab-typing-dot block h-[7px] w-[7px] rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void ask(question); }}
        className={cn(
          'flex flex-col gap-2 bg-base py-2',
          'max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[max(calc(var(--tab-bar-space)+0.5rem),calc(env(safe-area-inset-bottom)+0.5rem))] max-lg:z-[9]',
          'lg:sticky lg:bottom-0',
        )}
      >
        {error && <ErrorBanner {...error} />}
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="sr-only">{t.inputLabel}</label>
          <input
            id={inputId}
            value={question}
            maxLength={BOOST_QUESTION_MAX}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => setQuestion(e.target.value)}
            className="h-[52px] min-w-0 flex-1 rounded-lg border-[1.5px] border-line bg-card px-3.5 text-base text-ink placeholder:text-muted"
          />
          <button
            type="submit"
            aria-label={t.send}
            disabled={busy || question.trim() === ''}
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-lg bg-primary text-primary-contrast hover:bg-primary-hover disabled:opacity-40"
          >
            <NavIcon name="ti-send" className="h-6 w-6" />
          </button>
        </div>
      </form>
    </div>
  );
}
