'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useContext } from 'react';
import { Boost } from '@/components/boost';
import { useMessages } from '@/i18n/language-provider';
import { tanyaBoostMessages } from '@/i18n/messages/tanya-boost';
import { SessionContext } from '@/lib/session';

/** Where the chat lives (R10; UI-261 (26 Nov): *"new /tanya"*). */
export const TANYA_BOOST_HREF = '/tanya';

/**
 * ***Tanya Boost*'s button in the title row** (P19.40-T3 AC-1; R10, the owner, 27 Nov: *"a 40px round Boost-mascot head
 * with an orange ring, gently bobbing, right of the page title and left of the bell/avatar, on every page → chat page"*;
 * the stop motion's `.bbtn`). A link to `/tanya`, 44 × 44px for the finger, the 40px head inside it: Boost's *thinking*
 * pose cropped to his head on the orange tint, ringed in the primary orange, bobbing (`ab-boost-bob`, still for a reader
 * who asked for less motion). Named *Tanya Boost* for a screen reader and in its tooltip.
 *
 * **Only for whoever may ask** (`tanya_boost:ask`): a member of the KPM. The Super Admin, inside a KPM or not, and a
 * support session have none — the server refuses them too. Not drawn on the chat itself.
 */
export function BoostButton() {
  const t = useMessages(tanyaBoostMessages);
  const pathname = usePathname();
  const permissions = useContext(SessionContext)?.me?.permissions ?? [];
  if (!permissions.includes('tanya_boost:ask') || pathname === TANYA_BOOST_HREF) return null;
  return (
    <Link
      href={TANYA_BOOST_HREF}
      aria-label={t.button}
      title={t.button}
      data-boost-button=""
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      <span className="ab-boost-bob block h-10 w-10 overflow-hidden rounded-full border-2 border-primary bg-primary-50">
        <Boost pose="thinking" size={40} className="h-10 w-10 object-cover object-[50%_18%]" />
      </span>
    </Link>
  );
}
