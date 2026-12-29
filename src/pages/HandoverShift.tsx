import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import {
  CATEGORIES,
  REF_LAB_PRESETS,
  SHIFTS,
  acceptHandover,
  buildWhatsAppRecap,
  currentShiftWIB,
  emptyDoc,
  fetchHandover,
  fetchStaffUsernames,
  groupItemsLikeBook,
  listHandovers,
  listWaitingHandovers,
  newItem,
  nextShift,
  saveHandover,
  todayWIB,
  type HandoverCategory,
  type HandoverDoc,
  type HandoverItem,
  type HandoverShiftName,
} from '@/lib/handover-api';

interface HandoverShiftProps {
  instrument?: string | null;
  level?: string | null;
}

type Mode = 'list' | 'edit' | 'view';

const shiftLabel = (shift: HandoverShiftName) => SHIFTS.find((s) => s.value === shift)?.label ?? shift;
const shiftJam = (shift: HandoverShiftName) => SHIFTS.find((s) => s.value === shift)?.jam ?? '';
const catMeta = (id: HandoverCategory) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
const pendingCount = (doc: HandoverDoc) => (doc.items ?? []).filter((it) => it.status === 'PENDING').length;
const fmtWaktu = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit' })} ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
};

const STATUS_META: Record<HandoverDoc['status'], { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-amber-50 text-amber-700' },
  diserahkan: { label: 'Menunggu Diterima', className: 'bg-blue-50 text-blue-700' },
  diterima: { label: 'Diterima', className: 'bg-green-50 text-green-700' },
};

function StatusBadge({ status }: { status: HandoverDoc['status'] }) {
  const meta = STATUS_META[status] ?? STATUS_META.open;
  return <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', meta.className)}>{meta.label}</span>;
}

function StaffPicker({
  options,
  selected,
  onChange,
  accent = 'accent-teal-600',
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  accent?: string;
}) {
  const [open, setOpen] = useState(false);
  const all = [...new Set([...selected, ...options])];
  const toggle = (name: string) =>
    onChange(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name]);

  return (
    <div className="relative inline-block">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 min-w-44 justify-between gap-2 font-normal"
        onClick={() => setOpen((o) => !o)}
      >
        <span className={cn('truncate', !selected.length && 'text-muted-foreground')}>
          {selected.length ? selected.join(', ') : 'Pilih petugas'}
        </span>
        <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-9 z-20 max-h-64 w-52 overflow-y-auto rounded-md border bg-background p-1 shadow-md">
            {all.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">Daftar user kosong.</p>
            ) : (
              all.map((name) => (
                <label
                  key={name}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(name)}
                    onChange={() => toggle(name)}
                    className={cn('h-3.5 w-3.5', accent)}
                  />
                  {name}
                </label>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PendingSummary({ items, emptyMessage }: { items: HandoverItem[]; emptyMessage: string }) {
  const sections = groupItemsLikeBook(items);
  if (sections.length === 0) {
    return <p className="text-xs text-muted-foreground">{emptyMessage}</p>;
  }
  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      {sections.map((sec, idx) => (
        <div key={sec.key} className="space-y-0.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={cn('inline-block h-1.5 w-1.5 rounded-full', sec.dotColor)} />
            {idx + 1}. {sec.title} ({sec.rows.length})
          </p>
          <ul className="space-y-0.5 pl-3 text-xs text-muted-foreground">
            {sec.rows.map((it) => (
              <li key={it.id}>
                <span className="font-medium text-foreground">{it.patient_info || it.description}</span>
                {it.patient_info && it.description && ` (${it.description})`}
                {it.ref_lab && ` [${it.ref_lab}]`}
                {it.target_info && ` — ${it.target_info}`}
                {it.priority === 'CITO' && ' · CITO'}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ItemFlags({ item }: { item: HandoverItem }) {
  return (
    <>
      {item.priority === 'CITO' && (
        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">CITO</span>
      )}
      {item.is_carry_over && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">Operan</span>
      )}
    </>
  );
}

function ItemEditorRow({
  item,
  needsLab,
  onChange,
  onDelete,
}: {
  item: HandoverItem;
  needsLab: boolean;
  onChange: (next: HandoverItem) => void;
  onDelete: () => void;
}) {
  const meta = catMeta(item.category);
  return (
    <div
      className={cn(
        'grid gap-2 rounded-md border p-2 md:grid-cols-12',
        item.status === 'DONE' && 'opacity-60',
      )}
    >
      <div className="flex items-center gap-1.5 md:col-span-12">
        <label className="flex cursor-pointer items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={item.status === 'DONE'}
            onChange={(e) => onChange({ ...item, status: e.target.checked ? 'DONE' : 'PENDING' })}
            className="h-3.5 w-3.5 accent-green-600"
          />
          <span className={item.status === 'DONE' ? 'text-green-700' : 'text-muted-foreground'}>
            {item.status === 'DONE' ? 'Selesai' : 'Pending'}
          </span>
        </label>
        <button
          type="button"
          onClick={() => onChange({ ...item, priority: item.priority === 'CITO' ? 'NORMAL' : 'CITO' })}
          className={cn(
            'rounded-full border px-2 py-0.5 text-[11px] transition-colors',
            item.priority === 'CITO'
              ? 'border-red-300 bg-red-50 font-semibold text-red-700'
              : 'border-border text-muted-foreground',
          )}
          title="Toggle CITO"
        >
          CITO
        </button>
        <ItemFlags item={item} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto h-6 w-6 text-muted-foreground"
          onClick={onDelete}
          title="Hapus item"
        >
          <Trash2 size={13} />
        </Button>
      </div>
      <Input
        value={item.patient_info}
        onChange={(e) => onChange({ ...item, patient_info: e.target.value })}
        placeholder={meta.placeholderPatient}
        className="h-8 text-sm md:col-span-3"
      />
      <Input
        value={item.description}
        onChange={(e) => onChange({ ...item, description: e.target.value })}
        placeholder={meta.placeholderDesc}
        className="h-8 text-sm md:col-span-3"
      />
      <Input
        value={item.target_info}
        onChange={(e) => onChange({ ...item, target_info: e.target.value })}
        placeholder={meta.placeholderTarget}
        className="h-8 text-sm md:col-span-3"
      />
      {needsLab ? (
        <Input
          value={item.ref_lab}
          onChange={(e) => onChange({ ...item, ref_lab: e.target.value })}
          placeholder="Lab rujukan (cth: Biogen)"
          list="handover-ref-labs"
          className="h-8 text-sm md:col-span-3"
        />
      ) : (
        <div className="hidden md:col-span-3 md:block" />
      )}
    </div>
  );
}

/** Modal penyerahan shift — pilih petugas penyerah (>1, min 2) + catatan umum. */
function HandoverModal({
  doc,
  staffOptions,
  saving,
  onClose,
  onConfirm,
}: {
  doc: HandoverDoc;
  staffOptions: string[];
  saving: boolean;
  onClose: () => void;
  onConfirm: (petugas: string[], notes: string) => void;
}) {
  const [petugas, setPetugas] = useState<string[]>(doc.petugas);
  const [notes, setNotes] = useState(doc.general_notes ?? '');
  const pending = doc.items.filter((it) => it.status === 'PENDING');

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between border-b px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold">Serahkan Shift {shiftLabel(doc.shift)}</h3>
            <p className="text-xs text-muted-foreground">
              {doc.tanggal} • {pending.length} catatan pending akan diteruskan ke shift berikutnya.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-semibold">Petugas Penyerah Shift (bisa pilih &gt;1, min. 2)</span>
              <span className="text-xs font-semibold text-teal-700">
                Terpilih: {petugas.length ? petugas.join(', ') : '–'}
              </span>
            </div>
            <StaffPicker options={staffOptions} selected={petugas} onChange={setPetugas} />
            <p className="text-xs text-muted-foreground">
              {petugas.length >= 2
                ? `${petugas.length} petugas dipilih`
                : `Pilih minimal 2 petugas (${petugas.length}/2).`}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Ringkasan Catatan Pending ({pending.length})
            </h4>
            <PendingSummary
              items={pending}
              emptyMessage="Semua catatan di shift ini sudah selesai. Tidak ada pending yang perlu diteruskan."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="handover-notes" className="block text-xs font-semibold">
              Catatan Umum Shift (Opsional)
            </label>
            <textarea
              id="handover-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pesan umum untuk shift berikutnya (kondisi alat, reagen, jadwal driver)..."
              className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5">
          <p className="hidden text-xs text-muted-foreground sm:block">
            Daftar operan shift ini akan dikunci setelah diserahkan.
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="button"
              disabled={saving || petugas.length < 2}
              className="gap-1.5"
              onClick={() => onConfirm(petugas, notes)}
            >
              {saving ? <Loader2 className="animate-spin" size={15} /> : <ArrowRightLeft size={15} />}
              Konfirmasi Serahkan Shift
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Modal timbang terima — pilih petugas penerima (>1) + preview pending yang diteruskan. */
function AcceptModal({
  prevDoc,
  staffOptions,
  defaultReceiver,
  saving,
  onClose,
  onConfirm,
}: {
  prevDoc: HandoverDoc;
  staffOptions: string[];
  defaultReceiver: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: (receivers: string[]) => void;
}) {
  const [receivers, setReceivers] = useState<string[]>(defaultReceiver ? [defaultReceiver] : []);
  const pending = prevDoc.items.filter((it) => it.status === 'PENDING');
  const target = nextShift(prevDoc.tanggal, prevDoc.shift);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between border-b px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold">Timbang Terima Shift {shiftLabel(target.shift)}</h3>
            <p className="text-xs text-muted-foreground">
              Dari Shift {shiftLabel(prevDoc.shift)} ({prevDoc.tanggal}) • Diserahkan oleh{' '}
              <strong>{prevDoc.petugas.join(', ') || '–'}</strong> ({fmtWaktu(prevDoc.diserahkan_at)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {prevDoc.general_notes && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <strong className="mb-0.5 block">Catatan Shift {shiftLabel(prevDoc.shift)}:</strong>
              {prevDoc.general_notes}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-semibold">
                Pilih Petugas Penerima Shift {shiftLabel(target.shift)} (bisa &gt;1)
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                Terpilih: {receivers.length ? receivers.join(', ') : '–'}
              </span>
            </div>
            <StaffPicker
              options={staffOptions}
              selected={receivers}
              onChange={setReceivers}
              accent="accent-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Catatan Pending Yang Akan Diteruskan ({pending.length})
            </h4>
            <PendingSummary
              items={pending}
              emptyMessage="Tidak ada catatan pending dari shift sebelumnya. Shift baru akan dibuka bersih."
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t px-5 py-3.5">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            disabled={saving || receivers.length === 0}
            className="gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800"
            onClick={() => onConfirm(receivers)}
          >
            {saving ? <Loader2 className="animate-spin" size={15} /> : <CheckCircle2 size={15} />}
            Terima &amp; Buka Shift {shiftLabel(target.shift)}
          </Button>
        </div>
      </div>
    </div>
  );
}

function DocSections({ items }: { items: HandoverItem[] }) {
  const sections = groupItemsLikeBook(items);
  if (sections.length === 0) return <p className="text-xs text-muted-foreground">Belum ada item operan.</p>;
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {sections.map((sec, idx) => (
        <div key={sec.key} className="space-y-1 rounded-md border bg-background/70 p-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
            <span className={cn('inline-block h-1.5 w-1.5 rounded-full', sec.dotColor)} />
            {idx + 1}. {sec.title} ({sec.rows.length})
          </p>
          <ul className="space-y-0.5 text-xs">
            {sec.rows.map((it) => (
              <li key={it.id} className="flex items-start gap-1.5">
                {it.status === 'DONE' ? (
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-green-600" />
                ) : (
                  <Clock size={12} className="mt-0.5 shrink-0 text-amber-600" />
                )}
                <span className={cn(it.status === 'DONE' && 'text-muted-foreground line-through')}>
                  {it.patient_info && <strong>{it.patient_info}</strong>}
                  {it.description && <> ({it.description})</>}
                  {it.ref_lab && <> [{it.ref_lab}]</>}
                  {it.target_info && <> — {it.target_info}</>} <ItemFlags item={it} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function WaitingCard({
  doc,
  saving,
  onView,
  onAccept,
}: {
  doc: HandoverDoc;
  saving: boolean;
  onView: () => void;
  onAccept: () => void;
}) {
  const pending = pendingCount(doc);
  const target = nextShift(doc.tanggal, doc.shift);

  return (
    <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/60 p-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <ArrowRightLeft size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-amber-950">
            Menunggu Timbang Terima — Shift {shiftLabel(doc.shift)} ({doc.tanggal}) → Shift{' '}
            {shiftLabel(target.shift)}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Diserahkan oleh <strong className="text-foreground">{doc.petugas.join(', ') || '–'}</strong> pukul{' '}
            {fmtWaktu(doc.diserahkan_at)} · <strong>{pending}</strong> pending dari {doc.items.length} item
            siap diteruskan otomatis.
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1" onClick={onView}>
            <Eye size={14} /> Lihat
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800"
            disabled={saving}
            onClick={onAccept}
          >
            <CheckCircle2 size={14} /> Tinjau &amp; Terima Shift
          </Button>
        </div>
      </div>

      {doc.general_notes && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Catatan Shift:</strong> {doc.general_notes}
        </p>
      )}

      <DocSections items={doc.items} />
    </div>
  );
}

function ReadOnlySheet({ doc }: { doc: HandoverDoc }) {
  const sections = groupItemsLikeBook(doc.items);
  const pending = pendingCount(doc);

  return (
    <Card className="handover-print space-y-5 p-6">
      <div className="border-b pb-3 text-center">
        <h1 className="text-lg font-bold uppercase tracking-wide">Operan Shift</h1>
        <p className="text-xs text-muted-foreground">Laboratorium RS Petrokimia Gresik</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b pb-3 text-sm">
        <div>
          <span className="text-muted-foreground">Tanggal:</span>{' '}
          <span className="font-semibold">{doc.tanggal}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Shift:</span>{' '}
          <span className="font-semibold">
            {shiftLabel(doc.shift)} ({shiftJam(doc.shift)})
          </span>
        </div>
        <div>
          <span className="text-muted-foreground">Petugas:</span>{' '}
          <span className="font-semibold">{doc.petugas.join(', ') || '–'}</span>
        </div>
        <div className="ml-auto">
          <StatusBadge status={doc.status} />
        </div>
      </div>

      {doc.general_notes && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Catatan Shift:</strong> {doc.general_notes}
        </div>
      )}

      {sections.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Belum ada item operan.</p>
      ) : (
        sections.map((sec, idx) => (
          <div key={sec.key} className="space-y-1.5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
              <span className={cn('inline-block h-2 w-2 rounded-full', sec.dotColor)} />
              {idx + 1}. {sec.title}
            </h2>
            <ul className="space-y-1 pl-4 text-sm">
              {sec.rows.map((it) => (
                <li key={it.id} className="flex items-start gap-1.5">
                  {it.status === 'DONE' ? (
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-green-600" />
                  ) : (
                    <Clock size={14} className="mt-0.5 shrink-0 text-amber-600" />
                  )}
                  <span className={cn(it.status === 'DONE' && 'text-muted-foreground line-through')}>
                    {it.patient_info && <span className="font-medium">{it.patient_info}</span>}
                    {it.description && <> ({it.description})</>}
                    {it.ref_lab && <> [{it.ref_lab}]</>}
                    {it.target_info && <> — {it.target_info}</>}{' '}
                    <ItemFlags item={it} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      <div className="space-y-0.5 border-t pt-3 text-xs text-muted-foreground">
        <div>
          Total {doc.items.length} item · Pending {pending} · Selesai {doc.items.length - pending}
        </div>
        {doc.status !== 'open' && doc.diserahkan_at && (
          <div>
            Diserahkan: {doc.petugas.join(', ') || '–'} · {fmtWaktu(doc.diserahkan_at)}
          </div>
        )}
        {doc.status === 'diterima' && doc.accepted_at && (
          <div>
            Diterima: {doc.accepted_by.join(', ') || '–'} · {fmtWaktu(doc.accepted_at)}
          </div>
        )}
      </div>
    </Card>
  );
}

export function HandoverShift({ instrument }: HandoverShiftProps) {
  const embedded = !!instrument;
  const { user } = useAuth();
  const currentUsername = user?.username ?? '';

  const [mode, setMode] = useState<Mode>(embedded ? 'edit' : 'list');
  const [tanggal, setTanggal] = useState(todayWIB());
  const [shift, setShift] = useState<HandoverShiftName>(currentShiftWIB());
  const [doc, setDoc] = useState<HandoverDoc>(() => emptyDoc(todayWIB(), currentShiftWIB()));
  const [month, setMonth] = useState(todayWIB().slice(0, 7));
  const [docs, setDocs] = useState<HandoverDoc[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [nowDoc, setNowDoc] = useState<HandoverDoc | null>(null);
  const [nowLoading, setNowLoading] = useState(false);
  const [waitingDocs, setWaitingDocs] = useState<HandoverDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [staffOptions, setStaffOptions] = useState<string[]>([]);
  const [serahTarget, setSerahTarget] = useState<HandoverDoc | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<HandoverDoc | null>(null);

  useEffect(() => {
    void fetchStaffUsernames()
      .then(setStaffOptions)
      .catch(() => setStaffOptions([]));
  }, []);

  const loadDoc = useCallback(async (tgl: string, sh: HandoverShiftName, nextMode: Mode) => {
    setTanggal(tgl);
    setShift(sh);
    setLoading(true);
    try {
      const d = await fetchHandover(tgl, sh);
      setDoc(d);
      setMode(nextMode === 'edit' && d.status !== 'open' ? 'view' : nextMode);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat handover');
      setDoc(emptyDoc(tgl, sh));
      setMode(nextMode);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadList = useCallback(async (ym: string) => {
    setListLoading(true);
    try {
      const [y, m] = ym.split('-').map(Number);
      const from = `${ym}-01`;
      const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      setDocs(await listHandovers(from, to));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar handover');
      setDocs([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadNow = useCallback(async () => {
    setNowLoading(true);
    try {
      const [cur, waiting] = await Promise.all([
        fetchHandover(todayWIB(), currentShiftWIB()),
        listWaitingHandovers(),
      ]);
      setNowDoc(cur);
      setWaitingDocs(waiting);
    } catch {
      setNowDoc(null);
      setWaitingDocs([]);
    } finally {
      setNowLoading(false);
    }
  }, []);

  useEffect(() => {
    if (embedded) void loadDoc(todayWIB(), currentShiftWIB(), 'edit');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode === 'list') {
      void loadList(month);
      void loadNow();
    }
  }, [mode, month, loadList, loadNow]);

  const patch = (p: Partial<HandoverDoc>) => setDoc((prev) => ({ ...prev, ...p }));

  const setItems = (fn: (items: HandoverItem[]) => HandoverItem[]) =>
    setDoc((prev) => ({ ...prev, items: fn(prev.items) }));

  const updateItem = (id: string, next: HandoverItem) =>
    setItems((items) => items.map((it) => (it.id === id ? next : it)));

  const removeItem = (id: string) => setItems((items) => items.filter((it) => it.id !== id));

  const addItem = (category: HandoverCategory) =>
    setItems((items) => [...items, newItem(category)]);

  const refreshDashboard = () => {
    void loadNow();
    if (mode === 'list') void loadList(month);
  };

  const validatePetugas = (petugas: string[]) => {
    if (petugas.map((s) => s.trim()).filter(Boolean).length < 2) {
      toast.error('Minimal 2 petugas shift');
      return false;
    }
    return true;
  };

  async function handleSaveDraft() {
    if (!validatePetugas(doc.petugas)) return;
    setSaving(true);
    try {
      const saved = await saveHandover({ ...doc, status: 'open' });
      setDoc(saved);
      toast.success('Draft operan tersimpan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan handover');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmSerah(petugas: string[], notes: string) {
    const target = serahTarget ?? doc;
    if (!validatePetugas(petugas)) return;
    setSaving(true);
    try {
      const saved = await saveHandover({
        ...target,
        petugas,
        general_notes: notes,
        status: 'diserahkan',
        diserahkan_at: new Date().toISOString(),
      });
      setSerahTarget(null);
      if (target.tanggal === doc.tanggal && target.shift === doc.shift) {
        setDoc(saved);
        if (mode === 'edit') setMode('view');
      }
      toast.success(`Shift ${shiftLabel(target.shift)} diserahkan oleh ${saved.petugas.join(', ')}`);
      refreshDashboard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyerahkan shift');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelSerah(target: HandoverDoc) {
    setSaving(true);
    try {
      const saved = await saveHandover({ ...target, status: 'open', diserahkan_at: null });
      if (target.tanggal === doc.tanggal && target.shift === doc.shift) setDoc(saved);
      if (nowDoc && target.tanggal === nowDoc.tanggal && target.shift === nowDoc.shift) setNowDoc(saved);
      toast.info('Penyerahan shift dibatalkan. Daftar kembali terbuka untuk diedit.');
      refreshDashboard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membatalkan penyerahan');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmAccept(receivers: string[]) {
    if (!acceptTarget) return;
    if (receivers.length === 0) {
      toast.error('Pilih minimal 1 petugas penerima');
      return;
    }
    setSaving(true);
    try {
      const { prev, carried } = await acceptHandover(acceptTarget, receivers);
      const acceptedFrom = acceptTarget;
      setAcceptTarget(null);
      if (doc.tanggal === acceptedFrom.tanggal && doc.shift === acceptedFrom.shift) setDoc(prev);
      toast.success(
        `Timbang terima diterima oleh ${receivers.join(', ')}. ${carried} catatan pending diteruskan.`,
      );
      refreshDashboard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menerima operan');
    } finally {
      setSaving(false);
    }
  }

  function openSerah(target: HandoverDoc) {
    if (!validatePetugas(target.petugas)) {
      toast.error('Lengkapi minimal 2 petugas shift dulu sebelum menyerahkan');
      return;
    }
    setSerahTarget(target);
  }

  function jumpNext(from: HandoverDoc) {
    const n = nextShift(from.tanggal, from.shift);
    void loadDoc(n.tanggal, n.shift, 'edit');
  }

  async function handleCopyWA() {
    try {
      await navigator.clipboard.writeText(buildWhatsAppRecap(doc));
      toast.success('Rekap WhatsApp disalin');
    } catch {
      toast.error('Gagal menyalin ke clipboard');
    }
  }

  const datalist = (
    <datalist id="handover-ref-labs">
      {REF_LAB_PRESETS.map((lab) => (
        <option key={lab} value={lab} />
      ))}
    </datalist>
  );

  const modals = (
    <>
      {serahTarget && (
        <HandoverModal
          doc={serahTarget}
          staffOptions={staffOptions}
          saving={saving}
          onClose={() => setSerahTarget(null)}
          onConfirm={(petugas, notes) => void handleConfirmSerah(petugas, notes)}
        />
      )}
      {acceptTarget && (
        <AcceptModal
          prevDoc={acceptTarget}
          staffOptions={staffOptions}
          defaultReceiver={currentUsername}
          saving={saving}
          onClose={() => setAcceptTarget(null)}
          onConfirm={(receivers) => void handleConfirmAccept(receivers)}
        />
      )}
    </>
  );

  const nowTanggal = todayWIB();
  const nowShift = currentShiftWIB();
  const nowItems = nowDoc?.items ?? [];
  const nowPending = nowDoc ? pendingCount(nowDoc) : 0;
  const nowDone = nowItems.length - nowPending;
  const nowExists = !!nowDoc && (nowItems.length > 0 || nowDoc.petugas.length > 0 || nowDoc.status !== 'open');
  const waitingOther = waitingDocs.filter((w) => w.tanggal !== nowTanggal || w.shift !== nowShift);

  if (mode === 'list') {
    return (
      <div className="space-y-4">
        {datalist}
        {modals}
        <div>
          <h1 className="text-xl font-bold">Operan Shift</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan operan yang sedang berjalan & daftar dokumen siap serah.
          </p>
        </div>

        <Card className="relative overflow-hidden p-5">
          <div className="absolute inset-y-0 left-0 w-1 bg-teal-500" />
          <div className="flex flex-wrap items-start justify-between gap-4 pl-1">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                Operan Saat Ini
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-lg font-bold">Shift {shiftLabel(nowShift)}</span>
                <span className="text-sm text-muted-foreground">
                  {shiftJam(nowShift)} · {nowTanggal}
                </span>
                {nowDoc && nowExists && <StatusBadge status={nowDoc.status} />}
                {!nowExists && (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Belum Dibuka
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Petugas: {nowExists ? nowDoc.petugas.join(', ') || '–' : 'belum diisi'}
              </p>
              {nowDoc && nowExists && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {CATEGORIES.map((cat) => {
                    const n = nowItems.filter((it) => it.category === cat.id).length;
                    return (
                      <span
                        key={cat.id}
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px]',
                          n > 0 ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      >
                        {cat.shortLabel}: {n}
                      </span>
                    );
                  })}
                </div>
              )}
              {(nowDoc?.diserahkan_at || nowDoc?.accepted_at || nowDoc?.general_notes) && (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-1 text-xs text-muted-foreground">
                  {nowDoc?.diserahkan_at && nowExists && nowDoc.status !== 'open' && (
                    <span>
                      Serah: <strong className="text-foreground">{nowDoc.petugas.join(', ')}</strong> (
                      {fmtWaktu(nowDoc.diserahkan_at)})
                    </span>
                  )}
                  {nowDoc?.accepted_at && (
                    <span>
                      • Terima: <strong className="text-foreground">{nowDoc.accepted_by.join(', ')}</strong> (
                      {fmtWaktu(nowDoc.accepted_at)})
                    </span>
                  )}
                </div>
              )}
              {nowDoc?.general_notes && (
                <p className="mt-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <strong>Catatan Shift:</strong> {nowDoc.general_notes}
                </p>
              )}
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="flex gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-amber-600">{nowPending}</div>
                  <div className="text-[11px] uppercase text-muted-foreground">Pending</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-green-600">{nowDone}</div>
                  <div className="text-[11px] uppercase text-muted-foreground">Selesai</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">{nowItems.length}</div>
                  <div className="text-[11px] uppercase text-muted-foreground">Total</div>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                {nowExists && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1"
                    onClick={() => void loadDoc(nowTanggal, nowShift, 'view')}
                  >
                    <Eye size={14} /> Lihat
                  </Button>
                )}
                {(!nowDoc || nowDoc.status === 'open') && (
                  <Button
                    type="button"
                    variant={nowExists ? 'outline' : 'default'}
                    size="sm"
                    className="h-8 gap-1"
                    disabled={nowLoading}
                    onClick={() => void loadDoc(nowTanggal, nowShift, 'edit')}
                  >
                    {nowLoading ? <Loader2 className="animate-spin" size={14} /> : <Pencil size={14} />}
                    {nowExists ? 'Edit' : 'Buat Handover'}
                  </Button>
                )}
                {nowDoc?.status === 'open' && nowExists && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1"
                    disabled={saving || nowLoading}
                    onClick={() => openSerah(nowDoc)}
                  >
                    <ArrowRightLeft size={14} /> Serahkan Shift
                  </Button>
                )}
                {nowDoc?.status === 'diserahkan' && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      disabled={saving}
                      onClick={() => void handleCancelSerah(nowDoc)}
                    >
                      <RotateCcw size={14} /> Batalkan Penyerahan
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      onClick={() => jumpNext(nowDoc)}
                    >
                      Shift Berikutnya
                    </Button>
                  </>
                )}
                {nowDoc?.status === 'diterima' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1"
                    onClick={() => jumpNext(nowDoc)}
                  >
                    Shift Berikutnya
                  </Button>
                )}
              </div>
            </div>
          </div>
          {nowExists && (
            <div className="mt-4 border-t pt-3">
              <DocSections items={nowItems} />
            </div>
          )}
          {waitingOther.length > 0 && (
            <div className="mt-4 space-y-2 border-t pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Menunggu Timbang Terima ({waitingOther.length})
              </h3>
              {waitingOther.map((w) => (
                <WaitingCard
                  key={w.id ?? `${w.tanggal}-${w.shift}`}
                  doc={w}
                  saving={saving}
                  onView={() => void loadDoc(w.tanggal, w.shift, 'view')}
                  onAccept={() => setAcceptTarget(w)}
                />
              ))}
            </div>
          )}
        </Card>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Bulan</label>
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-40" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Tanggal baru</label>
            <Input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="font-mono-data h-9 w-40"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Shift</label>
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value as HandoverShiftName)}
              className="flex h-9 w-32 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {SHIFTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" onClick={() => void loadDoc(tanggal, shift, 'edit')} className="h-9 gap-1.5">
            <Pencil size={14} /> Buat / Edit Handover
          </Button>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Tanggal</th>
                <th className="px-4 py-2 text-left font-medium">Shift</th>
                <th className="px-4 py-2 text-left font-medium">Petugas</th>
                <th className="px-4 py-2 text-left font-medium">Ringkasan</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Memuat...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Belum ada handover di bulan ini.
                  </td>
                </tr>
              ) : (
                docs.map((d) => (
                  <tr key={d.id ?? `${d.tanggal}-${d.shift}`} className="border-t">
                    <td className="px-4 py-2 font-mono-data">{d.tanggal}</td>
                    <td className="px-4 py-2">{shiftLabel(d.shift)}</td>
                    <td className="px-4 py-2">
                      {d.petugas.join(', ') || '-'}
                      {d.accepted_by.length > 0 && (
                        <span className="block text-xs text-muted-foreground">
                          Diterima: {d.accepted_by.join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">
                      {(d.items ?? []).length} item · Pending {pendingCount(d)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1"
                          onClick={() => void loadDoc(d.tanggal, d.shift, 'view')}
                        >
                          <Eye size={14} /> Lihat
                        </Button>
                        {d.status === 'open' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1"
                            onClick={() => void loadDoc(d.tanggal, d.shift, 'edit')}
                          >
                            <Pencil size={14} /> Edit
                          </Button>
                        )}
                        {d.status === 'diserahkan' && (
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 gap-1 bg-emerald-700 text-white hover:bg-emerald-800"
                            disabled={saving}
                            onClick={() => setAcceptTarget(d)}
                          >
                            <CheckCircle2 size={14} /> Terima
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'view') {
    return (
      <div className="space-y-3">
        {datalist}
        {modals}
        <div className="flex flex-wrap items-center gap-2">
          {!embedded && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1 text-muted-foreground"
              onClick={() => setMode('list')}
            >
              <ArrowLeft size={15} /> Daftar
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" className="ml-auto gap-1" onClick={() => void handleCopyWA()}>
            <Copy size={14} /> Salin Rekap WA
          </Button>
          {doc.status === 'open' && (
            <>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => setMode('edit')}>
                <Pencil size={14} /> Edit
              </Button>
              <Button type="button" size="sm" className="gap-1" disabled={saving} onClick={() => openSerah(doc)}>
                <ArrowRightLeft size={14} /> Serahkan Shift
              </Button>
            </>
          )}
          {doc.status === 'diserahkan' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1"
                disabled={saving}
                onClick={() => void handleCancelSerah(doc)}
              >
                <RotateCcw size={14} /> Batalkan Penyerahan
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1 bg-emerald-700 text-white hover:bg-emerald-800"
                disabled={saving}
                onClick={() => setAcceptTarget(doc)}
              >
                <CheckCircle2 size={14} /> Terima Operan
              </Button>
            </>
          )}
          <Button type="button" size="sm" className="gap-1" onClick={() => window.print()}>
            <Printer size={14} /> Cetak
          </Button>
        </div>
        <ReadOnlySheet doc={doc} />
      </div>
    );
  }

  const headerControls = (
    <div className="flex flex-wrap items-center gap-2">
      {!embedded && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1 text-muted-foreground"
          onClick={() => setMode('list')}
        >
          <ArrowLeft size={15} /> Daftar
        </Button>
      )}
      <Input
        type="date"
        value={tanggal}
        onChange={(e) => void loadDoc(e.target.value, shift, 'edit')}
        className="font-mono-data h-9 w-40"
      />
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        {SHIFTS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => void loadDoc(tanggal, item.value, 'edit')}
            className={cn(
              'rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
              shift === item.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
            title={item.jam}
          >
            {item.label}
          </button>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" className="h-9 gap-1" onClick={() => setMode('view')}>
        <Eye size={14} /> Pratinjau
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {datalist}
      {modals}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Operan Shift</h1>
          <p className="text-sm text-muted-foreground">
            Buku operan shift: pasien belum entry / belum sampel, FU rujukan, sampel/kirim, dan catatan.
            {instrument ? ` Instrumen: ${instrument}.` : ''}
          </p>
        </div>
        {headerControls}
      </div>

      <Card className="relative space-y-5 p-5">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-background/70">
            <Loader2 className="animate-spin text-muted-foreground" size={20} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b pb-3">
          <div className="text-sm">
            <span className="text-muted-foreground">Tanggal:</span>{' '}
            <span className="font-semibold">{tanggal}</span>
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Shift:</span>{' '}
            <span className="font-semibold">
              {shiftLabel(shift)} ({shiftJam(shift)})
            </span>
          </div>
          <span className="ml-auto">
            <StatusBadge status={doc.status} />
          </span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-sm font-bold uppercase tracking-wide">Petugas Shift (min. 2)</h2>
          <StaffPicker
            options={staffOptions}
            selected={doc.petugas}
            onChange={(petugas) => patch({ petugas })}
          />
          <p className="text-xs text-muted-foreground">
            {doc.petugas.length >= 2
              ? `${doc.petugas.length} petugas dipilih`
              : `Pilih minimal 2 petugas (${doc.petugas.length}/2). Bisa lebih dari 2.`}
          </p>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-sm font-bold uppercase tracking-wide">Catatan Umum Shift</h2>
          <textarea
            rows={2}
            value={doc.general_notes}
            onChange={(e) => patch({ general_notes: e.target.value })}
            placeholder="Pesan umum untuk shift berikutnya (kondisi alat, reagen, jadwal driver)..."
            className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {CATEGORIES.map((cat, idx) => {
          const rows = doc.items.filter((it) => it.category === cat.id);
          const done = rows.filter((it) => it.status === 'DONE').length;
          return (
            <div key={cat.id} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wide">
                  {idx + 1}. {cat.label}
                </h2>
                {rows.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {done}/{rows.length} selesai
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto h-7 gap-1 text-xs"
                  onClick={() => addItem(cat.id)}
                >
                  <Plus size={13} /> Tambah
                </Button>
              </div>
              {rows.length === 0 ? (
                <p className="pl-1 text-xs text-muted-foreground">Belum ada item.</p>
              ) : (
                <div className="space-y-1.5">
                  {rows.map((it) => (
                    <ItemEditorRow
                      key={it.id}
                      item={it}
                      needsLab={cat.needsLab}
                      onChange={(next) => updateItem(it.id, next)}
                      onDelete={() => removeItem(it.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <span className="mr-auto text-xs text-muted-foreground">
            Total {doc.items.length} item · Pending {pendingCount(doc)} · Selesai{' '}
            {doc.items.length - pendingCount(doc)}
          </span>
          <Button type="button" variant="outline" onClick={() => void handleCopyWA()} disabled={saving}>
            <Copy size={14} /> Salin Rekap WA
          </Button>
          <Button type="button" variant="outline" onClick={() => void handleSaveDraft()} disabled={saving} className="gap-1.5">
            {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
            Simpan Draft
          </Button>
          <Button type="button" onClick={() => openSerah(doc)} disabled={saving} className="gap-1.5">
            <ArrowRightLeft size={16} />
            Serahkan Shift
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default HandoverShift;
