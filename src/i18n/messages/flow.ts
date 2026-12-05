import { defineMessages, type MessagesOf } from '@/i18n/catalogue';

/**
 * **The flow shell and the client rows both flows share** (P19.42-T3, T4; ADR-0302 §5, §6; §1, §3 (2 Dec); P0-0, P0-1
 * (2 Dec)): the ‹ by the title, the compact action bar's own words, and the *Umur* · *Kelamin* · *Merokok* rows of
 * Proposal ② and the Financial Needs Analysis' *Tentang klien*.
 *
 * **The Indonesian is the package's, verbatim**: *Umur* with *Ulang tahun berikutnya* under it (capital U), *Kelamin*
 * ***Laki-laki · Perempuan*** (as on staging, never *Pria · Wanita*), *Merokok* ***Tidak · Ya***, *Isi tanggal lahir*
 * (today's words for the calendar). A message never writes a figure: the caller writes the age.
 *
 * @moved components/flow/
 */
const en = {
  /** The ‹'s accessible name. */
  back: 'Back',
  umur: {
    label: 'Age',
    sub: 'Next birthday',
    /** The calendar button: it opens the date-of-birth picker. */
    pickBirthDate: 'Fill in the date of birth',
    less: 'One year younger',
    more: 'One year older',
  },
  kelamin: { label: 'Gender', male: 'Male', female: 'Female' },
  merokok: { label: 'Smoker', no: 'No', yes: 'Yes' },
};

const id: MessagesOf<typeof en> = {
  back: 'Kembali',
  umur: {
    label: 'Umur',
    sub: 'Ulang tahun berikutnya',
    pickBirthDate: 'Isi tanggal lahir',
    less: 'Kurangi satu tahun',
    more: 'Tambah satu tahun',
  },
  kelamin: { label: 'Kelamin', male: 'Laki-laki', female: 'Perempuan' },
  merokok: { label: 'Merokok', no: 'Tidak', yes: 'Ya' },
};

export const flowMessages = defineMessages({ en, id });
