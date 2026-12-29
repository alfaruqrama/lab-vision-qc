import { useNavigate } from 'react-router-dom';
import { BarChart3, Thermometer, FlaskConical, Shield, Users, Construction, Biohazard, Wrench, Droplets, EyeOff, ArrowRightLeft } from 'lucide-react';
import { useQCStore } from '@/hooks/use-qc-store';
import { useAuth } from '@/hooks/use-auth';
import { useModuleConfig } from '@/hooks/use-module-config';
import { useMemo } from 'react';
import { getOverallStatus } from '@/lib/westgard';
import type { WestgardStatus } from '@/lib/types';
import { isB3Connected } from '@/lib/b3-api';
import { DevModulePanel, type BaseModule } from '@/components/DevModulePanel';

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function formatTodayID() {
  const d = new Date();
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export default function PortalHome() {
  const navigate = useNavigate();
  const { records, connected } = useQCStore();
  const { user, canAccess } = useAuth();
  const { config } = useModuleConfig();

  const isDeveloper = user?.role === 'developer';

  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const qcToday = useMemo(() => records.filter(r => r.tanggal === todayKey), [records, todayKey]);
  const lastStatus = useMemo(() => {
    if (records.length === 0) return null;
    const last = records[records.length - 1];
    return getOverallStatus(Object.values(last.status).filter(Boolean) as WestgardStatus[]);
  }, [records]);

  const baseModules = [
    {
      title: 'Dashboard Kunjungan',
      desc: 'Omzet harian, kunjungan RJ/RI/IGD/MCU, dan laporan bulanan',
      icon: BarChart3,
      path: '/kunjungan',
      colorClass: 'bg-accent text-accent-foreground',
      badge: connected ? { label: 'LIVE · Google Sheets', live: true } : { label: 'OFFLINE', live: false },
      chips: ['Total Kunjungan', 'Omzet Harian', '% Target'],
      visible: canAccess('dashboard'),
      wip: false,
    },
    {
      title: 'Lab QC',
      desc: 'Input QC harian, grafik Levey-Jennings, dan laporan bulanan',
      icon: FlaskConical,
      path: '/qc',
      colorClass: 'bg-accent text-accent-foreground',
      badge: connected ? { label: 'LIVE', live: true } : { label: 'OFFLINE', live: false },
      chips: [
        `${qcToday.length} run hari ini`,
        lastStatus ? (lastStatus === 'ok' ? 'Pass' : lastStatus === 'warning' ? 'Warning' : 'Fail') : 'Belum ada data',
      ],
      visible: canAccess('qc'),
      wip: false,
    },
    {
      title: 'Operan Shift',
      desc: 'Operan shift: pasien belum entry/sampel, follow-up rujukan, sampel rujukan',
      icon: ArrowRightLeft,
      path: '/handover',
      colorClass: 'bg-teal-50 text-teal-700',
      badge: { label: 'AKTIF', live: true },
      chips: ['Belum Entry', 'Belum Sampel', 'Follow-up Rujukan'],
      visible: canAccess('handover'),
      wip: false,
    },
    {
      title: 'Manajemen B3',
      desc: 'Inventaris B3, log pemakaian harian, tracking limbah, dan laporan neraca B3',
      icon: Biohazard,
      path: '/b3',
      colorClass: 'bg-purple-50 text-purple-700',
      badge: isB3Connected() ? { label: 'LIVE · Google Sheets', live: true } : { label: 'BELUM KONFIGURASI', live: false },
      chips: ['Inventaris', 'Pemakaian', 'Limbah', 'Neraca B3'],
      visible: canAccess('b3'),
      wip: true,
    },
    {
      title: 'Transfusi Darah',
      desc: 'Digitalisasi pemberkasan dokumen transfusi — scan, upload, arsip',
      icon: Droplets,
      path: '/transfusi',
      colorClass: 'bg-red-50 text-red-700',
      badge: { label: 'AKTIF', live: true },
      chips: ['Scan Dokumen', 'Upload Drive', 'Arsip Digital'],
      visible: canAccess('suhu') || user?.role === 'admin' || user?.role === 'petugas' || user?.role === 'developer',
      wip: true,
    },
    {
      title: 'Monitor Suhu Lab',
      desc: 'Pantau suhu ruang lab, kulkas reagen, freezer, dan bank darah',
      icon: Thermometer,
      path: '/suhu',
      colorClass: 'bg-accent2 text-accent2-foreground',
      badge: { label: 'ADMIN ONLY', live: false },
      chips: [],
      visible: canAccess('suhu'),
      wip: true,
    },
    {
      title: 'Maintenance Alat',
      desc: 'Checklist & riwayat maintenance harian, mingguan, bulanan',
      icon: Wrench,
      path: '/maintenance',
      colorClass: 'bg-amber-100 text-amber-700',
      badge: { label: 'PETUGAS', live: false },
      chips: ['Checklist Harian', 'Checklist Berkala', 'Riwayat'],
      visible: canAccess('maintenance'),
      wip: false,
    },
    {
      title: 'Kelola User',
      desc: 'Manajemen user dan hak akses sistem',
      icon: Users,
      path: '/admin/users',
      colorClass: 'bg-red-50 text-red-700',
      badge: { label: 'ADMIN ONLY', live: false },
      chips: [],
      visible: canAccess('admin-users'),
      wip: false,
      lastRow: true,
    },
  ];

  // Apply config overrides per-module
  const modules = baseModules
    .map((mod) => {
      const ov = config[mod.path];
      const hidden = ov?.hidden === true;
      return {
        ...mod,
        wip: ov?.wip ?? mod.wip,
        desc: ov?.desc_override ?? mod.desc,
        chips: ov?.chips_override ?? mod.chips,
        badge: {
          label: ov?.badge_label ?? mod.badge.label,
          live: ov?.badge_live ?? mod.badge.live,
        },
        hidden,
      };
    })
    .filter((mod) => {
      if (!mod.visible) return false;
      if (mod.hidden && !isDeveloper) return false;
      return true;
    });

  // Separate "Kelola User" to its own row at the bottom, dan urutkan hidden ke akhir
  const lastRowMod = modules.find(m => (m as any).lastRow);
  const mainMods = modules
    .filter(m => !(m as any).lastRow)
    .sort((a, b) => Number(!!a.hidden) - Number(!!b.hidden));

  // Base info for DevModulePanel — semua modul yang secara akses visible untuk dev (dev bisa akses semua)
  const devPanelModules: BaseModule[] = isDeveloper
    ? baseModules.map((mod) => ({
        key: mod.path,
        title: mod.title,
        descDefault: mod.desc,
        badgeLabelDefault: mod.badge.label,
        badgeLiveDefault: mod.badge.live,
        chipsDefault: mod.chips,
        wipDefault: mod.wip,
      }))
    : [];

  function ModCard({ mod, onClick }: { mod: typeof modules[number]; onClick: () => void }) {
    return (
      <button
        onClick={onClick}
        className={`card-clinical p-5 text-left group hover:shadow-md hover:ring-1 hover:ring-accent transition-all duration-200 hover:scale-[1.01] relative overflow-hidden ${
          mod.hidden ? 'opacity-60 ring-1 ring-red-300' : ''
        }`}
      >
        {mod.hidden && isDeveloper && (
          <div className="absolute inset-x-0 top-0 flex items-center gap-1.5 bg-red-50 border-b border-red-200 px-3 py-1.5 z-10">
            <EyeOff size={11} className="text-red-600 shrink-0" />
            <span className="text-[10px] font-semibold text-red-700 tracking-wide">HIDDEN — DEV ONLY</span>
          </div>
        )}
        {mod.wip && !mod.hidden && (
          <div className="absolute inset-x-0 top-0 flex items-center gap-1.5 bg-amber-50 border-b border-amber-200 px-3 py-1.5">
            <Construction size={11} className="text-amber-600 shrink-0" />
            <span className="text-[10px] font-semibold text-amber-700 tracking-wide">WIP — DALAM PENGEMBANGAN</span>
          </div>
        )}
        <div className={`flex items-start gap-3 mb-3 ${mod.wip || mod.hidden ? 'mt-7' : ''}`}>
          <div className={`w-10 h-10 rounded-xl ${mod.colorClass} flex items-center justify-center shrink-0`}>
            <mod.icon size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm">{mod.title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{mod.desc}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 mb-3">
          <span className={`w-1.5 h-1.5 rounded-full ${mod.badge.live ? 'bg-success animate-pulse-dot' : 'bg-muted-foreground/40'}`} />
          <span className="text-[10px] font-medium text-muted-foreground">{mod.badge.label}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {mod.chips.map((chip) => (
            <span key={chip} className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">{chip}</span>
          ))}
        </div>
      </button>
    );
  }

  return (
    <div className="grid-bg min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold">Selamat datang, {user?.nama || 'User'}</h1>
          <h2 className="text-xl md:text-2xl font-display font-bold text-accent">{formatTodayID()}</h2>
          <p className="text-sm text-muted-foreground mt-1">Pilih modul untuk mulai bekerja</p>
        </div>

        {/* Module cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {mainMods.map((mod) => (
            <ModCard key={mod.path} mod={mod} onClick={() => navigate(mod.path)} />
          ))}
        </div>

        {/* Kelola User — selalu di baris terakhir, sendiri */}
        {lastRowMod && (
          <div className="max-w-sm">
            <ModCard mod={lastRowMod} onClick={() => navigate(lastRowMod.path)} />
          </div>
        )}

        {/* Dev-only panel */}
        {isDeveloper && <DevModulePanel modules={devPanelModules} />}

        {/* Footer */}
        <div className="card-clinical p-4 flex items-center gap-3 text-xs text-muted-foreground">
          <Shield size={14} className="shrink-0" />
          <div className="flex-1">
            <span className="font-medium">Portal Lab Internal v1.0 · RS Petrokimia Gresik · 2026</span>
            <span className="block text-[10px]">Data internal rumah sakit — tidak untuk publik</span>
          </div>
          <span className="text-[10px] font-semibold tracking-widest uppercase text-muted-foreground/60">Developed by RAMA</span>
        </div>
      </div>
    </div>
  );
}
