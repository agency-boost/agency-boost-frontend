import { describe, expect, it } from 'vitest';
import { attendanceRows, attendanceTabOf, checkInUrl, codeFromScan } from './event-check-in';

const CODE = 'c1.64b7f0c2a1b2c3d4e5f60718.1q2w3e.AbCdEfGhIjKlMnOpQrStUv';

describe('QR check-in, as the screens derive it (P19.34-T2)', () => {
  it('AC-2 the QR carries the app’s own check-in address, so a phone camera opens the app on it', () => {
    expect(checkInUrl(CODE, 'https://agencyboost.id')).toBe(`https://agencyboost.id/events/check-in?c=${CODE}`);
  });

  it('AC-2 reads the code out of the address or as it is, and nothing else', () => {
    expect(codeFromScan(checkInUrl(CODE, 'https://staging.agencyboost.id'))).toBe(CODE);
    expect(codeFromScan(`  ${CODE} `)).toBe(CODE);
    for (const other of ['https://example.com/?c=x', 'https://agencyboost.id/events/check-in', 'hello', '', `https://agencyboost.id/join?c=${CODE}`]) {
      expect(codeFromScan(other)).toBeNull();
    }
  });

  it('AC-4 Daftar hadir: checked in whatever they answered; said Hadir and did not come; Tolak or no answer', () => {
    expect(attendanceTabOf({ checkedInAt: '2026-11-26T02:05:00Z', rsvp: 'cancelled' })).toBe('checkIn');
    expect(attendanceTabOf({ checkedInAt: null, rsvp: 'going' })).toBe('noShow');
    expect(attendanceTabOf({ checkedInAt: null, rsvp: 'cancelled' })).toBe('notComing');
    expect(attendanceTabOf({ checkedInAt: null, rsvp: null })).toBe('notComing');
  });

  it('AC-4 the Check-in tab is newest first, the others by name', () => {
    const row = (name: string, over: object) => ({
      membershipId: name, name, orgLevelCode: 'AGENT', rung: 'Agent', said: null, attended: null, status: 'unconfirmed' as const,
      self: false, rsvp: null, checkedInAt: null, ...over,
    });
    const people = [
      row('Bill', { checkedInAt: '2026-11-26T02:12:00Z' }), row('Felicia', { checkedInAt: '2026-11-26T02:05:00Z' }),
      row('Zaki', { rsvp: 'going' }), row('Ani', { rsvp: 'going' }),
    ];
    expect(attendanceRows(people, 'checkIn').map((r) => r.name)).toEqual(['Bill', 'Felicia']);
    expect(attendanceRows(people, 'noShow').map((r) => r.name)).toEqual(['Ani', 'Zaki']);
  });
});
