import { isConnected } from './api';
import { getStoredAuth } from './auth-api';
import { createSupabaseClient } from './supabase';

export type HandoverShiftName = 'PAGI' | 'SIANG' | 'MALAM';
export type HandoverStatus = 'open' | 'diserahkan' | 'diterima';
export type HandoverCategory =
  | 'BELUM_ENTRY'
  | 'BELUM_SAMPEL'
  | 'FOLLOW_UP_RUJUKAN'
  | 'SAMPEL_RUJUKAN'
  | 'LAIN_LAIN';
export type ItemStatus = 'PENDING' | 'DONE';
export type ItemPriority = 'NORMAL' | 'CITO';

export interface HandoverItem {
  id: string;
  category: HandoverCategory;
  ref_lab: string;
  patient_info: string;
  description: string;
  target_info: string;
  priority: ItemPriority;
  status: ItemStatus;
  is_carry_over: boolean;
}

export interface HandoverDoc {
  id?: string;
  tanggal: string;
  shift: HandoverShiftName;
  petugas: string[];
  items: HandoverItem[];
  general_notes: string;
  status: HandoverStatus;
  diserahkan_at?: string | null;
  accepted_by: string[];
  accepted_at?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BookSection {
  key: string;
  title: string;
  categoryId: HandoverCategory;
  refLab: string;
  dotColor: string;
  rows: HandoverItem[];
}

export const SHIFTS: { value: HandoverShiftName; label: string; jam: string }[] = [
  { value: 'PAGI', label: 'Pagi', jam: '07.00–14.00' },
  { value: 'SIANG', label: 'Siang', jam: '14.00–21.00' },
  { value: 'MALAM', label: 'Malam', jam: '21.00–07.00' },
];

export const REF_LAB_PRESETS = ['Biogen', 'Prodia', 'Pramita', 'PKM Alun-Alun', 'PMI', 'BBLK', 'PA'];

export const CATEGORIES: {
  id: HandoverCategory;
  label: string;
  shortLabel: string;
  placeholderPatient: string;
  placeholderDesc: string;
  placeholderTarget: string;
  needsLab: boolean;
}[] = [
  {
    id: 'BELUM_ENTRY',
    label: 'Pasien Belum Entry',
    shortLabel: 'Belum Entry',
    placeholderPatient: 'Nama pasien (cth: Firmandika)',
    placeholderDesc: 'Keterangan / pemeriksaan',
    placeholderTarget: 'Tgl / keterangan (cth: 12/12, Pantau WA)',
    needsLab: false,
  },
  {
    id: 'BELUM_SAMPEL',
    label: 'Pasien Belum Sampel',
    shortLabel: 'Belum Sampel',
    placeholderPatient: 'Nama pasien (cth: Supriyanto)',
    placeholderDesc: 'Jenis sampel / pemeriksaan (cth: UBT, Fecal, BTA Pagi)',
    placeholderTarget: 'Jadwal sampling (cth: 18/12, 5/6 Jan)',
    needsLab: false,
  },
  {
    id: 'FOLLOW_UP_RUJUKAN',
    label: 'Follow Up Rujukan',
    shortLabel: 'FU Rujukan',
    placeholderPatient: 'Nama pasien (cth: Gabrina Almahira)',
    placeholderDesc: 'Jenis pemeriksaan (cth: Kul. Darah, Fecal, ASTO)',
    placeholderTarget: 'Tgl kirim / target hasil',
    needsLab: true,
  },
  {
    id: 'SAMPEL_RUJUKAN',
    label: 'Sampel Rujukan / Kirim',
    shortLabel: 'Sampel / Kirim',
    placeholderPatient: 'Nama pasien (cth: Azkiya Kamila)',
    placeholderDesc: 'Jenis sampel / pemeriksaan (cth: ASTO, Kirim PMI)',
    placeholderTarget: 'Jadwal kirim (cth: 10/12, Driver 06.00)',
    needsLab: true,
  },
  {
    id: 'LAIN_LAIN',
    label: 'Lain-lain / Catatan',
    shortLabel: 'Lain-lain',
    placeholderPatient: 'Judul singkat (cth: Jadwal FNA, Buku PA)',
    placeholderDesc: 'Catatan operasional, jadwal FNA, QC, dll',
    placeholderTarget: 'Tanggal / jam terkait',
    needsLab: false,
  },
];

const LOCAL_KEY = 'shift_handovers';

/** Username petugas dari tabel profiles (user aktif). */
export async function fetchStaffUsernames(): Promise<string[]> {
  if (!isConnected()) return [];
  const auth = getStoredAuth();
  if (!auth) return [];
  const client = createSupabaseClient(auth.token);
  // RLS profiles hanya izinkan admin / baris sendiri, jadi pakai RPC security definer.
  const { data, error } = await client.rpc('list_active_usernames');
  if (error) throw new Error(error.message);
  const names = ((data || []) as ({ username?: string | null } | string)[])
    .map((r) => (typeof r === 'string' ? r : r.username ?? '').trim())
    .filter(Boolean);
  return [...new Set(names)].sort();
}

export function todayWIB(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function currentShiftWIB(): HandoverShiftName {
  const hour = new Date(Date.now() + 7 * 60 * 60 * 1000).getUTCHours();
  if (hour >= 7 && hour < 14) return 'PAGI';
  if (hour >= 14 && hour < 21) return 'SIANG';
  return 'MALAM';
}

export function newItem(category: HandoverCategory, patch: Partial<HandoverItem> = {}): HandoverItem {
  return {
    id: crypto.randomUUID(),
    category,
    ref_lab: '',
    patient_info: '',
    description: '',
    target_info: '',
    priority: 'NORMAL',
    status: 'PENDING',
    is_carry_over: false,
    ...patch,
  };
}

export function emptyDoc(tanggal: string, shift: HandoverShiftName): HandoverDoc {
  return {
    tanggal,
    shift,
    petugas: [],
    items: [],
    general_notes: '',
    status: 'open',
    accepted_by: [],
  };
}

function readLocal(): HandoverDoc[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as HandoverDoc[]) : [];
  } catch {
    return [];
  }
}

function localKey(tanggal: string, shift: HandoverShiftName): string {
  return `${tanggal}:${shift}`;
}

export async function listHandovers(fromTanggal: string, toTanggal: string): Promise<HandoverDoc[]> {
  if (!isConnected()) {
    return readLocal()
      .filter((d) => d.tanggal >= fromTanggal && d.tanggal <= toTanggal)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.shift.localeCompare(a.shift));
  }

  const auth = getStoredAuth();
  if (!auth) return [];

  const client = createSupabaseClient(auth.token);
  const { data, error } = await client
    .from('shift_handovers')
    .select('*')
    .gte('tanggal', fromTanggal)
    .lte('tanggal', toTanggal)
    .order('tanggal', { ascending: false })
    .order('shift', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data || []) as unknown as HandoverDoc[]).map((d) => ({
    ...d,
    items: d.items ?? [],
    petugas: d.petugas ?? [],
    accepted_by: d.accepted_by ?? [],
    general_notes: d.general_notes ?? '',
  }));
}

/** Semua dokumen berstatus `diserahkan` (menunggu timbang terima). */
export async function listWaitingHandovers(): Promise<HandoverDoc[]> {
  if (!isConnected()) {
    return readLocal()
      .filter((d) => d.status === 'diserahkan')
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.shift.localeCompare(b.shift));
  }

  const auth = getStoredAuth();
  if (!auth) return [];

  const client = createSupabaseClient(auth.token);
  const { data, error } = await client
    .from('shift_handovers')
    .select('*')
    .eq('status', 'diserahkan')
    .order('tanggal', { ascending: true })
    .order('shift', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data || []) as unknown as HandoverDoc[]).map((d) => ({
    ...d,
    items: d.items ?? [],
    petugas: d.petugas ?? [],
    accepted_by: d.accepted_by ?? [],
    general_notes: d.general_notes ?? '',
  }));
}

export async function fetchHandover(tanggal: string, shift: HandoverShiftName): Promise<HandoverDoc> {
  if (!isConnected()) {
    const found = readLocal().find((d) => d.tanggal === tanggal && d.shift === shift);
    return found ?? emptyDoc(tanggal, shift);
  }

  const auth = getStoredAuth();
  if (!auth) return emptyDoc(tanggal, shift);

  const client = createSupabaseClient(auth.token);
  const { data, error } = await client
    .from('shift_handovers')
    .select('*')
    .eq('tanggal', tanggal)
    .eq('shift', shift)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return emptyDoc(tanggal, shift);

  const doc = data as unknown as HandoverDoc;
  return {
    ...emptyDoc(tanggal, shift),
    ...doc,
    items: doc.items ?? [],
    petugas: doc.petugas ?? [],
    accepted_by: doc.accepted_by ?? [],
    general_notes: doc.general_notes ?? '',
  };
}

function cleanItems(items: HandoverItem[]): HandoverItem[] {
  return items
    .map((it) => ({
      ...it,
      ref_lab: it.ref_lab.trim(),
      patient_info: it.patient_info.trim(),
      description: it.description.trim(),
      target_info: it.target_info.trim(),
    }))
    .filter((it) => it.patient_info || it.description);
}

export async function saveHandover(doc: HandoverDoc): Promise<HandoverDoc> {
  const clean: HandoverDoc = {
    ...doc,
    petugas: doc.petugas.map((s) => s.trim()).filter(Boolean),
    items: cleanItems(doc.items),
    general_notes: (doc.general_notes ?? '').trim(),
    accepted_by: (doc.accepted_by ?? []).filter(Boolean),
  };
  const now = new Date().toISOString();

  if (!isConnected()) {
    const rows = readLocal().filter((r) => !(r.tanggal === clean.tanggal && r.shift === clean.shift));
    const saved: HandoverDoc = {
      ...clean,
      id: clean.id ?? `local-${localKey(clean.tanggal, clean.shift)}`,
      updated_at: now,
    };
    localStorage.setItem(LOCAL_KEY, JSON.stringify([...rows, saved]));
    return saved;
  }

  const auth = getStoredAuth();
  if (!auth) throw new Error('Not authenticated');

  const client = createSupabaseClient(auth.token);
  const payload = {
    tanggal: clean.tanggal,
    shift: clean.shift,
    petugas: clean.petugas,
    items: clean.items,
    general_notes: clean.general_notes,
    status: clean.status,
    diserahkan_at: clean.diserahkan_at ?? null,
    accepted_by: clean.accepted_by,
    accepted_at: clean.accepted_at ?? null,
    updated_at: now,
  };
  const { data, error } = await client
    .from('shift_handovers')
    .upsert(payload, { onConflict: 'tanggal,shift' })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as unknown as HandoverDoc;
}

/** Shift sebelumnya dalam urutan PAGI → SIANG → MALAM → (besok) PAGI. */
export function prevShift(tanggal: string, shift: HandoverShiftName): { tanggal: string; shift: HandoverShiftName } {
  if (shift === 'SIANG') return { tanggal, shift: 'PAGI' };
  if (shift === 'MALAM') return { tanggal, shift: 'SIANG' };
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return { tanggal: d.toISOString().slice(0, 10), shift: 'MALAM' };
}

/** Shift berikutnya dalam urutan PAGI → SIANG → MALAM → (besok) PAGI. */
export function nextShift(tanggal: string, shift: HandoverShiftName): { tanggal: string; shift: HandoverShiftName } {
  if (shift === 'PAGI') return { tanggal, shift: 'SIANG' };
  if (shift === 'SIANG') return { tanggal, shift: 'MALAM' };
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return { tanggal: d.toISOString().slice(0, 10), shift: 'PAGI' };
}

/**
 * Timbang terima (mengikuti file referensi): shift penyerah → `diterima`
 * (accepted_by/accepted_at), pastikan shift berikutnya ada (open), lalu
 * teruskan otomatis item PENDING shift penyerah sebagai carry-over.
 */
export async function acceptHandover(
  prevDoc: HandoverDoc,
  receivers: string[],
): Promise<{ prev: HandoverDoc; current: HandoverDoc; carried: number }> {
  const now = new Date().toISOString();
  const prev = await saveHandover({
    ...prevDoc,
    status: 'diterima',
    accepted_by: receivers.map((s) => s.trim()).filter(Boolean),
    accepted_at: now,
  });

  const target = nextShift(prevDoc.tanggal, prevDoc.shift);
  const cur = await fetchHandover(target.tanggal, target.shift);
  const carried = prevDoc.items
    .filter((it) => it.status === 'PENDING')
    .map((it) => ({ ...it, id: crypto.randomUUID(), is_carry_over: true }));
  const current = await saveHandover({ ...cur, items: [...cur.items, ...carried] });
  return { prev, current, carried: carried.length };
}

/** Kelompokkan item sesuai struktur buku operan (sub-grup per lab rujukan). */
export function groupItemsLikeBook(items: HandoverItem[]): BookSection[] {
  items = items ?? [];
  const sections: BookSection[] = [];
  const pushGrouped = (
    category: HandoverCategory,
    mkKey: (lab: string) => string,
    mkTitle: (lab: string) => string,
    dotColor: string,
  ) => {
    const byLab = new Map<string, HandoverItem[]>();
    for (const it of items.filter((i) => i.category === category)) {
      const lab = it.ref_lab.trim();
      byLab.set(lab, [...(byLab.get(lab) ?? []), it]);
    }
    for (const [lab, rows] of byLab) {
      sections.push({ key: mkKey(lab), title: mkTitle(lab), categoryId: category, refLab: lab, dotColor, rows });
    }
  };

  pushGrouped('BELUM_ENTRY', () => 'BELUM_ENTRY', () => 'Pasien Belum Entry', 'bg-blue-600');
  pushGrouped('BELUM_SAMPEL', () => 'BELUM_SAMPEL', () => 'Pasien Belum Sampel', 'bg-amber-500');
  pushGrouped(
    'FOLLOW_UP_RUJUKAN',
    (lab) => `FU_${lab || 'OTHER'}`,
    (lab) => (lab ? `FU ${lab}` : 'Follow Up Rujukan Lainnya'),
    'bg-purple-600',
  );
  pushGrouped(
    'SAMPEL_RUJUKAN',
    (lab) => `SAMPLE_${lab || 'OTHER'}`,
    (lab) => (lab ? (lab.toUpperCase() === 'PMI' ? 'Kirim PMI' : `Bahan ${lab}`) : 'Sampel Rujukan Lainnya'),
    'bg-teal-600',
  );
  pushGrouped('LAIN_LAIN', () => 'LAIN_LAIN', () => 'Lain-lain / Catatan Operasional', 'bg-slate-500');
  return sections;
}

const fmtSlash = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
};

/** Teks rekap WhatsApp 6 bagian standar operasional lab. */
export function buildWhatsAppRecap(doc: HandoverDoc, onlyPending = false): string {
  const meta = SHIFTS.find((s) => s.value === doc.shift) ?? SHIFTS[0];
  const src = onlyPending ? doc.items.filter((it) => it.status === 'PENDING') : doc.items;
  const isPmi = (it: HandoverItem) =>
    it.category === 'SAMPEL_RUJUKAN' && it.ref_lab.trim().toUpperCase() === 'PMI';

  const sections: { num: number; title: string; rows: HandoverItem[] }[] = [
    { num: 1, title: 'PASIEN BELUM ENTRY', rows: src.filter((it) => it.category === 'BELUM_ENTRY') },
    { num: 2, title: 'PASIEN BELUM SAMPEL', rows: src.filter((it) => it.category === 'BELUM_SAMPEL') },
    { num: 3, title: 'FOLLOW UP RUJUKAN', rows: src.filter((it) => it.category === 'FOLLOW_UP_RUJUKAN') },
    { num: 4, title: 'JADWAL PENGIRIMAN PMI', rows: src.filter(isPmi) },
    {
      num: 5,
      title: 'JADWAL PENGIRIMAN RUJUKAN',
      rows: src.filter((it) => it.category === 'SAMPEL_RUJUKAN' && !isPmi(it)),
    },
    { num: 6, title: 'LAIN-LAIN & INFORMASI OPERASIONAL', rows: src.filter((it) => it.category === 'LAIN_LAIN') },
  ];

  const lines = [
    '*LAPORAN OPERAN SHIFT LABORATORIUM RS*',
    `Tanggal: ${fmtSlash(doc.tanggal)}`,
    `Shift: Shift ${meta.label} (${meta.jam.replace('–', ' - ')})`,
    `Petugas: ${
      doc.petugas.length && doc.accepted_by.length
        ? `${doc.petugas.join(', ')} -> ${doc.accepted_by.join(', ')}`
        : doc.petugas.join(', ') || '-'
    }`,
    '----------------------------------------',
    '',
  ];

  for (const sec of sections) {
    lines.push(`*${sec.num}. ${sec.title} (${sec.rows.length})*`);
    if (sec.rows.length === 0) {
      lines.push('- Nihil');
    } else {
      sec.rows.forEach((it, idx) => {
        const parts = [`${idx + 1}. ${it.status === 'DONE' ? '✅ [SELESAI]' : '⏳ [PENDING]'}`];
        if (it.patient_info) parts.push(`*${it.patient_info}*`);
        if (it.ref_lab && !isPmi(it)) parts.push(`[${it.ref_lab}]`);
        if (it.description) parts.push(it.patient_info ? `(${it.description})` : `*${it.description}*`);
        if (it.target_info) parts.push(`- Tgl: ${it.target_info}`);
        if (it.priority === 'CITO') parts.push('🚨*(CITO)*');
        if (it.is_carry_over) parts.push('*(Operan)*');
        lines.push(parts.join(' '));
      });
    }
    lines.push('');
  }

  if (doc.general_notes?.trim()) {
    lines.push(`*Catatan Shift:* ${doc.general_notes.trim()}`);
    lines.push('');
  }

  const pending = doc.items.filter((it) => it.status === 'PENDING').length;
  const done = doc.items.filter((it) => it.status === 'DONE').length;
  lines.push('----------------------------------------');
  lines.push(`Total Pending : ${pending} item | Selesai: ${done} item`);
  return lines.join('\n');
}
