import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Database,
  Users,
  Folders,
  Kanban,
  Columns,
  CheckSquare,
  FileText,
  Pulse,
  Bell,
  UploadSimple,
  MagnifyingGlass,
  DownloadSimple,
  ArrowsClockwise,
  Trash,
  Eye,
  Lock,
  Key,
  ArrowLeft,
  HardDrive,
  X,
  CaretLeft,
  CaretRight,
  CaretUp,
  CaretDown,
  LinkSimple,
  SlidersHorizontal,
  UserPlus,
  Prohibit,
  CheckCircle,
  Megaphone,
  ArrowSquareOut,
  type Icon
} from '@phosphor-icons/react';
import { apiClient, ApiError } from '../../services/apiClient';

interface AdminPageProps {
  onNavigateApp: () => void;
  onNavigateAuth: () => void;
  onNavigateLanding: () => void;
  onOpenWorkspace?: (workspaceId: string) => void;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'shares'
  | 'settings'
  | 'workspaces'
  | 'workspace_members'
  | 'boards'
  | 'columns'
  | 'cards'
  | 'pages'
  | 'activities'
  | 'notifications'
  | 'uploads'
  | 'local_storage';

interface SessionState {
  loading: boolean;
  authorized: boolean;
  configured: boolean;
  mode: 'email' | 'key' | 'unconfigured';
  email?: string;
  hasKey: boolean;
  hasEmails: boolean;
  serverOffline?: boolean;
}

interface OverviewPayload {
  counts: Record<string, number>;
  totalUploadBytes: number;
  activeSharesCount: number;
  priorityBreakdown: { urgent: number; high: number; medium: number; low: number };
  roleBreakdown: { owner: number; admin: number; member: number; viewer: number };
  activitySeries: Array<{
    date: string;
    label: string;
    users: number;
    cards: number;
    pages: number;
    activities: number;
  }>;
  recentUsers: Record<string, unknown>[];
  recentActivities: Record<string, unknown>[];
}

interface ShareAuditItem {
  id: string;
  entityType: 'board' | 'page';
  title: string;
  workspaceId: string;
  workspaceName: string;
  shareToken: string;
  updatedAt: number;
}

interface SystemSettingsState {
  broadcast: { enabled: boolean; message: string; tone: 'info' | 'warning' | 'success' };
  featureFlags: {
    focusTimer: boolean;
    dailyHabits: boolean;
    publicSharing: boolean;
    docsToKanban: boolean;
    registration: boolean;
  };
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: AdminTab; label: string; icon: Icon }>;
}> = [
  {
    title: 'Utama',
    items: [
      { id: 'overview', label: 'Ringkasan & Grafik', icon: ShieldCheck },
      { id: 'users', label: 'Manajemen Users', icon: Users },
      { id: 'shares', label: 'Audit Share Links', icon: LinkSimple },
      { id: 'settings', label: 'Sistem & Flags', icon: SlidersHorizontal }
    ]
  },
  {
    title: 'Tabel Database',
    items: [
      { id: 'workspaces', label: 'Workspaces', icon: Folders },
      { id: 'workspace_members', label: 'Members', icon: Users },
      { id: 'boards', label: 'Boards', icon: Kanban },
      { id: 'columns', label: 'Columns', icon: Columns },
      { id: 'cards', label: 'Cards', icon: CheckSquare },
      { id: 'pages', label: 'Pages', icon: FileText },
      { id: 'activities', label: 'Activities', icon: Pulse },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'uploads', label: 'Uploads', icon: UploadSimple }
    ]
  },
  {
    title: 'Browser',
    items: [{ id: 'local_storage', label: 'Local Storage', icon: HardDrive }]
  }
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTs(ts: unknown): string {
  const num = Number(ts);
  if (!num || Number.isNaN(num)) return '-';
  return new Date(num).toLocaleString('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

function formatCell(value: unknown, key: string): string {
  if (value === null || value === undefined || value === '') return '-';
  if (key.endsWith('At') || key === 'createdAt' || key === 'updatedAt' || key === 'joinedAt') {
    return formatTs(value);
  }
  if (key === 'size' && typeof value === 'number') {
    return formatBytes(value);
  }
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (typeof value === 'object') {
    if (Array.isArray(value)) return `${value.length} item`;
    return JSON.stringify(value).slice(0, 60);
  }
  const str = String(value);
  return str.length > 72 ? `${str.slice(0, 72)}...` : str;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  onNavigateApp,
  onNavigateAuth,
  onNavigateLanding,
  onOpenWorkspace
}) => {
  const [session, setSession] = useState<SessionState>({
    loading: true,
    authorized: false,
    configured: false,
    mode: 'unconfigured',
    hasKey: false,
    hasEmails: false
  });
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overviewData, setOverviewData] = useState<OverviewPayload | null>(null);
  const [sharesList, setSharesList] = useState<ShareAuditItem[]>([]);
  const [settingsState, setSettingsState] = useState<SystemSettingsState>({
    broadcast: { enabled: false, message: '', tone: 'info' },
    featureFlags: {
      focusTimer: true,
      dailyHabits: true,
      publicSharing: true,
      docsToKanban: true,
      registration: true
    }
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [tableRows, setTableRows] = useState<Record<string, unknown>[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tableOffset, setTableOffset] = useState(0);
  const [pageSize, setPageSize] = useState<number>(25);
  const [sortBy, setSortBy] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sharesTotal, setSharesTotal] = useState(0);
  const [sharesOffset, setSharesOffset] = useState(0);
  const [localOffset, setLocalOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [inspectRow, setInspectRow] = useState<Record<string, unknown> | null>(null);
  const [inspectMode, setInspectMode] = useState<'preview' | 'json'>('json');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [localStorageRows, setLocalStorageRows] = useState<Record<string, unknown>[]>([]);

  // Modals untuk manajemen user
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUserForm, setNewUserForm] = useState({ name: '', email: '', password: '' });
  const [resetPwTarget, setResetPwTarget] = useState<{ id: string; email: string } | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const loadLocalStorageSnapshot = useCallback(() => {
    const items: Record<string, unknown>[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (!key.startsWith('yuumotion_') && !key.startsWith('yuumotion')) continue;
      const raw = localStorage.getItem(key) || '';
      let parsed: unknown = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Biarkan string biasa jika bukan JSON
      }
      items.push({
        id: key,
        key,
        size: raw.length,
        preview: raw.slice(0, 90),
        data: parsed
      });
    }
    items.sort((a, b) => String(a.key).localeCompare(String(b.key)));
    setLocalStorageRows(items);
  }, []);

  const checkSession = useCallback(async () => {
    setSession((prev) => ({ ...prev, loading: true }));
    try {
      const res = await apiClient.admin.session();
      setSession({
        loading: false,
        authorized: res.authorized,
        configured: res.configured,
        mode: res.mode,
        email: res.email,
        hasKey: res.hasKey,
        hasEmails: res.hasEmails,
        serverOffline: false
      });
    } catch {
      setSession({
        loading: false,
        authorized: false,
        configured: false,
        mode: 'unconfigured',
        hasKey: false,
        hasEmails: false,
        serverOffline: true
      });
    }
  }, []);

  useEffect(() => {
    void checkSession();
    loadLocalStorageSnapshot();
  }, [checkSession, loadLocalStorageSnapshot]);

  const loadActiveTabData = useCallback(async () => {
    if (activeTab === 'local_storage') {
      loadLocalStorageSnapshot();
      return;
    }
    if (!session.authorized) return;

    setLoadingData(true);
    setDataError(null);
    setConfirmDeleteId(null);
    try {
      if (activeTab === 'overview') {
        const res = await apiClient.admin.overview();
        setOverviewData(res);
      } else if (activeTab === 'shares') {
        const res = await apiClient.admin.listShares({
          q: searchQuery.trim() || undefined,
          limit: pageSize,
          offset: sharesOffset
        });
        setSharesList(res.shares);
        setSharesTotal(res.total);
      } else if (activeTab === 'settings') {
        const res = await apiClient.admin.getSettings();
        setSettingsState(res);
      } else {
        const res = await apiClient.admin.listTable(activeTab, {
          q: searchQuery.trim() || undefined,
          limit: pageSize,
          offset: tableOffset,
          sortBy: sortBy || undefined,
          sortDir
        });
        setTableRows(res.rows);
        setTableTotal(res.total);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Gagal memuat data admin.';
      setDataError(msg);
    } finally {
      setLoadingData(false);
    }
  }, [
    activeTab,
    session.authorized,
    searchQuery,
    tableOffset,
    sharesOffset,
    pageSize,
    sortBy,
    sortDir,
    loadLocalStorageSnapshot
  ]);

  useEffect(() => {
    void loadActiveTabData();
  }, [loadActiveTabData]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKeyInput.trim()) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      await apiClient.admin.unlock(adminKeyInput.trim());
      setAdminKeyInput('');
      await checkSession();
    } catch (err) {
      setUnlockError(err instanceof ApiError ? err.message : 'Gagal memverifikasi Admin Key.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleLock = async () => {
    try {
      await apiClient.admin.lock();
    } finally {
      await checkSession();
    }
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const snapshot = await apiClient.admin.exportAll();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yuumotion-db-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Snapshot JSON berhasil diunduh.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal mengekspor data.');
    } finally {
      setExporting(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    setDataError(null);
    try {
      await apiClient.admin.seedDemo(true);
      await loadActiveTabData();
      showToast('Data demo berhasil diperbarui.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal menjalankan seeder demo.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    if (activeTab === 'overview' || activeTab === 'shares' || activeTab === 'settings') return;
    if (activeTab === 'local_storage') {
      localStorage.removeItem(id);
      setConfirmDeleteId(null);
      loadLocalStorageSnapshot();
      return;
    }

    try {
      await apiClient.admin.deleteRow(activeTab, id);
      setConfirmDeleteId(null);
      await loadActiveTabData();
      showToast('Baris data dihapus.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal menghapus baris data.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.admin.createUser(newUserForm);
      setCreateUserOpen(false);
      setNewUserForm({ name: '', email: '', password: '' });
      await loadActiveTabData();
      showToast('Akun pengguna baru berhasil dibuat.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal membuat akun pengguna.');
    }
  };

  const handleToggleUserStatus = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await apiClient.admin.setUserStatus(id, nextStatus);
      await loadActiveTabData();
      showToast(nextStatus === 'suspended' ? 'Akun dinonaktifkan.' : 'Akun diaktifkan kembali.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwTarget) return;
    try {
      await apiClient.admin.resetUserPassword(resetPwTarget.id, resetPwValue);
      setResetPwTarget(null);
      setResetPwValue('');
      showToast('Password pengguna berhasil diperbarui.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal mereset password.');
    }
  };

  const handleRevokeShare = async (entityType: 'board' | 'page', id: string) => {
    try {
      await apiClient.admin.revokeShare(entityType, id);
      await loadActiveTabData();
      showToast('Tautan publik berhasil dicabut.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal mencabut tautan publik.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setDataError(null);
    try {
      const updated = await apiClient.admin.saveSettings(settingsState);
      setSettingsState(updated as SystemSettingsState);
      showToast('Pengaturan sistem & feature flags tersimpan.');
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  };

  const renderOverview = () => {
    const counts = overviewData?.counts || {};
    const series = overviewData?.activitySeries || [];
    const maxSeriesVal = Math.max(
      1,
      ...series.map((s) => Math.max(s.activities, s.cards, s.pages, s.users))
    );

    const priority = overviewData?.priorityBreakdown || { urgent: 0, high: 0, medium: 0, low: 0 };
    const totalPriority = Math.max(1, priority.urgent + priority.high + priority.medium + priority.low);

    const roles = overviewData?.roleBreakdown || { owner: 0, admin: 0, member: 0, viewer: 0 };
    const totalRoles = Math.max(1, roles.owner + roles.admin + roles.member + roles.viewer);

    return (
      <div className="space-y-6">
        {/* Hero KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest">
            <div className="flex items-center justify-between text-muted">
              <span className="text-xs font-medium">Total Pengguna</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-project-accent text-project-solid">
                <Users size={16} />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold">{counts.users ?? 0}</p>
            <p className="mt-1 text-[11px] text-muted">
              {counts.workspace_members ?? 0} keanggotaan aktif
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest">
            <div className="flex items-center justify-between text-muted">
              <span className="text-xs font-medium">Workspace & Board</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Folders size={16} />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold">{counts.workspaces ?? 0}</p>
            <p className="mt-1 text-[11px] text-muted">
              {counts.boards ?? 0} board, {counts.columns ?? 0} kolom
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest">
            <div className="flex items-center justify-between text-muted">
              <span className="text-xs font-medium">Konten (Cards & Docs)</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckSquare size={16} />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold">
              {(counts.cards ?? 0) + (counts.pages ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {counts.cards ?? 0} kartu, {counts.pages ?? 0} dokumen
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest">
            <div className="flex items-center justify-between text-muted">
              <span className="text-xs font-medium">Storage & Share Aktif</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <LinkSimple size={16} />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold">
              {formatBytes(overviewData?.totalUploadBytes || 0)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {counts.uploads ?? 0} file, {overviewData?.activeSharesCount ?? 0} tautan publik
            </p>
          </div>
        </div>

        {/* Visual Charts Row */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* 7-Day Activity Bar Chart */}
          <div className="xl:col-span-2 rounded-2xl border border-border bg-surface p-5 shadow-card-rest space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold">Aktivitas 7 Hari Terakhir</h2>
                <p className="text-[11px] text-muted">
                  Tren harian aktivitas tim, pembaruan kartu, dokumen baru, dan registrasi
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-project-solid" /> Aktivitas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Kartu
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Dokumen
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> User
                </span>
              </div>
            </div>

            <div className="grid h-44 grid-cols-7 items-end gap-2 border-b border-border/70 pb-2 pt-4">
              {series.map((day) => {
                const barH = (val: number) => `${Math.max(val > 0 ? 12 : 4, Math.round((val / maxSeriesVal) * 100))}%`;
                return (
                  <div
                    key={day.date}
                    className="group flex h-full flex-col items-center justify-end gap-1.5"
                    title={`${day.label}: ${day.activities} aktivitas, ${day.cards} kartu, ${day.pages} dokumen, ${day.users} user`}
                  >
                    <div className="flex h-full w-full items-end justify-center gap-1">
                      <div
                        className="w-2.5 rounded-t-md bg-project-solid transition-all group-hover:brightness-110"
                        style={{ height: barH(day.activities) }}
                      />
                      <div
                        className="w-2.5 rounded-t-md bg-blue-500 transition-all group-hover:brightness-110"
                        style={{ height: barH(day.cards) }}
                      />
                      <div
                        className="w-2.5 rounded-t-md bg-emerald-500 transition-all group-hover:brightness-110"
                        style={{ height: barH(day.pages) }}
                      />
                      <div
                        className="w-2.5 rounded-t-md bg-amber-500 transition-all group-hover:brightness-110"
                        style={{ height: barH(day.users) }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-7 gap-2 text-center text-[10px] text-muted">
              {series.map((day) => (
                <span key={day.date} className="truncate">
                  {day.label}
                </span>
              ))}
            </div>
          </div>

          {/* Priority & Role Breakdown */}
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-card-rest space-y-5">
            <div className="space-y-2.5">
              <h2 className="font-display text-sm font-bold">Distribusi Prioritas Kartu</h2>
              {[
                { label: 'Urgent', count: priority.urgent, color: 'bg-red-500' },
                { label: 'High', count: priority.high, color: 'bg-amber-500' },
                { label: 'Medium', count: priority.medium, color: 'bg-blue-500' },
                { label: 'Low', count: priority.low, color: 'bg-slate-400' }
              ].map((item) => {
                const pct = Math.round((item.count / totalPriority) * 100);
                return (
                  <div key={item.label} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-text">{item.label}</span>
                      <span className="text-muted">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-bg">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-border pt-4 space-y-2">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-muted">
                Komposisi Role Anggota
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { label: 'Owner', count: roles.owner },
                  { label: 'Admin', count: roles.admin },
                  { label: 'Member', count: roles.member },
                  { label: 'Viewer', count: roles.viewer }
                ].map((r) => (
                  <div
                    key={r.label}
                    className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-1.5"
                  >
                    <span className="text-muted">{r.label}</span>
                    <span className="font-semibold text-text">
                      {r.count} ({Math.round((r.count / totalRoles) * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Recent Users & Activities */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">Pengguna Terbaru</h2>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className="text-[11px] font-medium text-project-solid hover:underline cursor-pointer"
              >
                Kelola Semua
              </button>
            </div>
            <div className="divide-y divide-border/60">
              {(overviewData?.recentUsers || []).map((u) => (
                <div key={String(u.id)} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-semibold text-text">{String(u.name || '-')}</p>
                    <p className="text-[11px] text-muted">{String(u.email || '-')}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        u.status === 'suspended'
                          ? 'bg-red-500/10 text-red-600'
                          : 'bg-emerald-500/10 text-emerald-600'
                      }`}
                    >
                      {u.status === 'suspended' ? 'Suspended' : 'Aktif'}
                    </span>
                    <p className="mt-0.5 text-[10px] text-muted">{formatTs(u.createdAt)}</p>
                  </div>
                </div>
              ))}
              {(overviewData?.recentUsers || []).length === 0 && (
                <p className="py-4 text-center text-xs text-muted">Belum ada pengguna terdaftar.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">Aktivitas Terbaru</h2>
              <button
                type="button"
                onClick={() => setActiveTab('activities')}
                className="text-[11px] font-medium text-project-solid hover:underline cursor-pointer"
              >
                Lihat Log
              </button>
            </div>
            <div className="divide-y divide-border/60">
              {(overviewData?.recentActivities || []).map((act) => (
                <div key={String(act.id)} className="flex items-start justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-text truncate">
                      <span className="font-semibold">{String(act.userName || '-')}</span>:{' '}
                      {String(act.summary || act.action || '-')}
                    </p>
                    <p className="text-[11px] text-muted">Workspace: {String(act.workspaceId || '-')}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">{formatTs(act.createdAt)}</span>
                </div>
              ))}
              {(overviewData?.recentActivities || []).length === 0 && (
                <p className="py-4 text-center text-xs text-muted">Belum ada aktivitas tercatat.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const handleSortColumn = (col: string) => {
    if (activeTab === 'local_storage') return;
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setTableOffset(0);
  };

  const handleExportCsv = (rows: Record<string, unknown>[], filenamePrefix: string) => {
    if (rows.length === 0) return;
    const keys = Object.keys(rows[0]);
    const escapeCsv = (val: unknown) => {
      const raw = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
      return `"${raw.replace(/"/g, '""')}"`;
    };
    const lines = [keys.join(','), ...rows.map((r) => keys.map((k) => escapeCsv(r[k])).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yuumotion-${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV ${filenamePrefix} berhasil diunduh.`);
  };

  const renderPaginationBar = (total: number, offset: number, onOffsetChange: (next: number) => void) => {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(totalPages, Math.floor(offset / pageSize) + 1);
    const startIdx = total === 0 ? 0 : offset + 1;
    const endIdx = Math.min(offset + pageSize, total);

    const pageNumbers: number[] = [];
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, startPage + 4);
    for (let p = startPage; p <= endPage; p += 1) pageNumbers.push(p);

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/40 px-4 py-2.5 text-xs text-muted">
        <div className="flex items-center gap-3">
          <span>
            Menampilkan {startIdx} sampai {endIdx} dari {total} baris
          </span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              onOffsetChange(0);
            }}
            className="rounded-lg border border-border bg-surface px-2 py-1 text-[11px] text-text cursor-pointer"
            aria-label="Jumlah baris per halaman"
          >
            {[10, 25, 50, 100].map((sz) => (
              <option key={sz} value={sz}>
                {sz} / hal
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onOffsetChange(Math.max(0, offset - pageSize))}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <CaretLeft size={13} />
            Prev
          </button>
          {pageNumbers.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onOffsetChange((p - 1) * pageSize)}
              className={`min-w-[28px] rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                p === currentPage
                  ? 'border-project-solid bg-project-solid text-white'
                  : 'border-border bg-surface text-text hover:bg-bg'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onOffsetChange(offset + pageSize)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
            <CaretRight size={13} />
          </button>
        </div>
      </div>
    );
  };

  const renderSharesAudit = () => {
    if (loadingData) {
      return (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-xs text-muted">
          Memuat daftar tautan publik...
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold">Audit Tautan Publik (Share Links)</h2>
            <p className="text-xs text-muted">
              Pantau dan cabut akses publik untuk board maupun dokumen yang sedang dibagikan.
            </p>
          </div>
          <span className="rounded-full bg-project-accent px-3 py-1 text-xs font-semibold text-project-solid">
            {sharesList.length} tautan aktif
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card-rest">
          {sharesList.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              Tidak ada board atau dokumen yang sedang dibagikan secara publik.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Judul</th>
                    <th className="px-4 py-3">Workspace</th>
                    <th className="px-4 py-3">Tautan</th>
                    <th className="px-4 py-3">Diperbarui</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {sharesList.map((item) => (
                    <tr key={`${item.entityType}-${item.id}`} className="hover:bg-bg/40">
                      <td className="px-4 py-2.5">
                        <span className="rounded-full bg-project-accent px-2 py-0.5 text-[10px] font-semibold uppercase text-project-solid">
                          {item.entityType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-text">{item.title}</td>
                      <td className="px-4 py-2.5 text-muted">{item.workspaceName}</td>
                      <td className="px-4 py-2.5">
                        <a
                          href={`/share/${item.shareToken}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-project-solid hover:underline"
                        >
                          /share/{item.shareToken}
                          <ArrowSquareOut size={12} />
                        </a>
                      </td>
                      <td className="px-4 py-2.5 text-muted">{formatTs(item.updatedAt)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleRevokeShare(item.entityType, item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Prohibit size={13} />
                          Cabut Akses
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {sharesTotal > 0 && renderPaginationBar(sharesTotal, sharesOffset, setSharesOffset)}
        </div>
      </div>
    );
  };

  const renderSystemSettings = () => (
    <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-6">
      <div>
        <h2 className="font-display text-base font-bold">Sistem Broadcast & Feature Flags</h2>
        <p className="text-xs text-muted">
          Atur pengumuman global aplikasi dan aktifkan atau nonaktifkan fitur secara langsung.
        </p>
      </div>

      {/* Broadcast Banner Card */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card-rest space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-project-accent text-project-solid">
              <Megaphone size={16} />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold">Broadcast Pengumuman Global</h3>
              <p className="text-[11px] text-muted">
                Ditampilkan sebagai banner di bagian atas aplikasi untuk semua pengguna.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={settingsState.broadcast.enabled}
              onChange={(e) =>
                setSettingsState((prev) => ({
                  ...prev,
                  broadcast: { ...prev.broadcast, enabled: e.target.checked }
                }))
              }
              className="h-4 w-4 accent-project-solid cursor-pointer"
            />
            Aktifkan Banner
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted">Warna / Nada</label>
            <select
              value={settingsState.broadcast.tone}
              onChange={(e) =>
                setSettingsState((prev) => ({
                  ...prev,
                  broadcast: {
                    ...prev.broadcast,
                    tone: e.target.value as 'info' | 'warning' | 'success'
                  }
                }))
              }
              className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-text cursor-pointer"
            >
              <option value="info">Info (Biru/Pastel)</option>
              <option value="warning">Peringatan (Kuning)</option>
              <option value="success">Sukses (Hijau)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted">Pesan Pengumuman</label>
            <input
              type="text"
              value={settingsState.broadcast.message}
              onChange={(e) =>
                setSettingsState((prev) => ({
                  ...prev,
                  broadcast: { ...prev.broadcast, message: e.target.value }
                }))
              }
              placeholder="Contoh: Pemeliharaan database terjadwal pukul 23:00 WIB."
              className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-text focus:border-project-solid focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Feature Flags Card */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card-rest space-y-4">
        <div>
          <h3 className="font-display text-sm font-bold">Feature Flags</h3>
          <p className="text-[11px] text-muted">
            Kendalikan ketersediaan modul dan registrasi publik tanpa perlu deploy ulang.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              key: 'focusTimer' as const,
              title: 'Focus Timer (Pomodoro)',
              desc: 'Widget timer fokus 25 menit di header workspace.'
            },
            {
              key: 'dailyHabits' as const,
              title: 'Daily Habit Strip',
              desc: 'Checklist rutinitas harian di tampilan board.'
            },
            {
              key: 'docsToKanban' as const,
              title: 'Docs to Kanban Bridge',
              desc: 'Tombol konversi 1-klik dari dokumen ke kartu board.'
            },
            {
              key: 'publicSharing' as const,
              title: 'Public Share Links',
              desc: 'Mengizinkan pembuatan tautan bagikan publik.'
            },
            {
              key: 'registration' as const,
              title: 'Registrasi Akun Terbuka',
              desc: 'Jika dimatikan, hanya Admin yang bisa menambah user baru.'
            }
          ].map((flag) => (
            <label
              key={flag.key}
              className="flex items-start justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 cursor-pointer hover:border-project-solid/50"
            >
              <div>
                <p className="text-xs font-semibold text-text">{flag.title}</p>
                <p className="mt-0.5 text-[11px] text-muted">{flag.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={settingsState.featureFlags[flag.key]}
                onChange={(e) =>
                  setSettingsState((prev) => ({
                    ...prev,
                    featureFlags: { ...prev.featureFlags, [flag.key]: e.target.checked }
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-project-solid cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={savingSettings}
          className="rounded-xl bg-project-solid px-5 py-2 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-60 cursor-pointer"
        >
          {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Sistem'}
        </button>
      </div>
    </form>
  );

  const renderTable = () => {
    const isLocal = activeTab === 'local_storage';
    const fullRows = isLocal ? localStorageRows : tableRows;
    const rows = isLocal ? localStorageRows.slice(localOffset, localOffset + pageSize) : tableRows;
    const totalCount = isLocal ? fullRows.length : tableTotal;

    if (loadingData) {
      return (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-xs text-muted">
          Memuat data tabel...
        </div>
      );
    }

    if (rows.length === 0) {
      return (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-xs text-muted">
          Belum ada data yang cocok pada tabel ini.
        </div>
      );
    }

    const columnsList = isLocal
      ? ['key', 'size', 'preview']
      : Object.keys(rows[0]).filter((k) => k !== 'contentHtml' && k !== 'description').slice(0, 7);

    return (
      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card-rest">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-muted">
                {columnsList.map((col) => (
                  <th key={col} className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSortColumn(col)}
                      className={`inline-flex items-center gap-1 uppercase ${
                        isLocal ? 'cursor-default' : 'hover:text-text cursor-pointer'
                      }`}
                    >
                      {col}
                      {!isLocal && sortBy === col && (
                        sortDir === 'asc' ? <CaretUp size={11} /> : <CaretDown size={11} />
                      )}
                    </button>
                  </th>
                ))}
                <th className="whitespace-nowrap px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((row, idx) => {
                const rowId = String(row.id || row.key || idx);
                const isConfirming = confirmDeleteId === rowId;
                const userStatus = String(row.status || 'active');
                return (
                  <tr key={rowId} className="hover:bg-bg/40 transition-colors">
                    {columnsList.map((col) => (
                      <td key={col} className="max-w-[260px] truncate px-4 py-2.5 text-text">
                        {col === 'status' ? (
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              row[col] === 'suspended'
                                ? 'bg-red-500/10 text-red-600'
                                : 'bg-emerald-500/10 text-emerald-600'
                            }`}
                          >
                            {String(row[col] || 'active')}
                          </span>
                        ) : (
                          formatCell(row[col], col)
                        )}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {activeTab === 'users' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleUserStatus(rowId, userStatus)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                userStatus === 'suspended'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                                  : 'border-amber-500/30 bg-amber-500/10 text-amber-600'
                              }`}
                              title={userStatus === 'suspended' ? 'Aktifkan akun' : 'Suspend akun'}
                            >
                              {userStatus === 'suspended' ? (
                                <CheckCircle size={13} />
                              ) : (
                                <Prohibit size={13} />
                              )}
                              {userStatus === 'suspended' ? 'Aktifkan' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetPwTarget({ id: rowId, email: String(row.email || rowId) });
                                setResetPwValue('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2 py-1 text-[11px] font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                              title="Reset Password"
                            >
                              <Key size={13} />
                            </button>
                          </>
                        )}
                        {activeTab === 'workspaces' && onOpenWorkspace && (
                          <button
                            type="button"
                            onClick={() => onOpenWorkspace(rowId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-project-solid/30 bg-project-accent/60 px-2.5 py-1 text-[11px] font-semibold text-project-solid hover:bg-project-accent cursor-pointer"
                            title="Masuk ke workspace sebagai viewer"
                          >
                            <ArrowSquareOut size={13} />
                            Masuk
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectRow(row);
                            setInspectMode(
                              typeof row.contentHtml === 'string' ||
                                (typeof row.mimeType === 'string' && row.mimeType.startsWith('image/'))
                                ? 'preview'
                                : 'json'
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                        >
                          <Eye size={13} />
                          Detail
                        </button>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRow(rowId)}
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                            >
                              Konfirmasi
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-border bg-bg px-2 py-1 text-[11px] text-muted hover:text-text cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rowId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-500/10 cursor-pointer"
                            title="Hapus data"
                          >
                            <Trash size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {renderPaginationBar(totalCount, isLocal ? localOffset : tableOffset, isLocal ? setLocalOffset : setTableOffset)}
      </div>
    );
  };

  if (session.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-xs text-muted">
        Memeriksa otorisasi System Admin...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-text">
      {/* Header Bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateApp}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 cursor-pointer"
            >
              <ArrowLeft size={14} />
              Workspace
            </button>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-project-solid text-white">
                <Database size={16} weight="bold" />
              </span>
              <div>
                <h1 className="font-display text-sm font-bold leading-tight">
                  Yuumotion Admin Console
                </h1>
                <p className="text-[11px] text-muted">
                  {session.authorized
                    ? `Akses aktif (${session.email || 'Admin Key'})`
                    : session.serverOffline
                      ? 'Mode inspeksi lokal (server API tidak terhubung)'
                      : 'Gerbang akses data sistem'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toastMsg && (
              <span className="rounded-xl bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {toastMsg}
              </span>
            )}
            {session.authorized && (
              <>
                <button
                  type="button"
                  onClick={() => void loadActiveTabData()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                >
                  <ArrowsClockwise size={14} />
                  Refresh
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedDemo()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 disabled:opacity-60 cursor-pointer"
                >
                  <Database size={14} />
                  {seeding ? 'Mengisi...' : 'Seed Data'}
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportAll()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-project-solid px-3 py-1.5 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-60 cursor-pointer"
                >
                  <DownloadSimple size={14} />
                  {exporting ? 'Mengekspor...' : 'Export JSON'}
                </button>
                {session.mode === 'key' && (
                  <button
                    type="button"
                    onClick={() => void handleLock()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted hover:text-text cursor-pointer"
                  >
                    <Lock size={14} />
                    Kunci
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!session.authorized && activeTab !== 'local_storage' ? (
          <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-card-rest space-y-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-project-accent text-project-solid">
                <ShieldCheck size={20} weight="duotone" />
              </span>
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold">Otorisasi Konsol Admin</h2>
                <p className="text-xs leading-relaxed text-muted">
                  Halaman ini menampilkan statistik sistem, manajemen user, audit tautan publik, pengaturan fitur, dan seluruh tabel database server.
                </p>
              </div>
            </div>

            {session.serverOffline ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
                Server API backend tidak terjangkau dari sesi ini. Anda masih dapat memeriksa data browser lokal melalui tab Local Storage di bawah.
              </div>
            ) : !session.configured ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200 space-y-1.5">
                <p className="font-semibold">Akses admin server belum dikonfigurasi.</p>
                <p>
                  Tambahkan <code className="rounded bg-bg/80 px-1 py-0.5">ADMIN_EMAILS</code> atau{' '}
                  <code className="rounded bg-bg/80 px-1 py-0.5">ADMIN_KEY</code> pada environment server.
                </p>
              </div>
            ) : null}

            {session.hasKey && (
              <form onSubmit={(e) => void handleUnlock(e)} className="space-y-3">
                <label className="block text-xs font-semibold text-text">Masuk dengan Admin Key</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input
                      type="password"
                      value={adminKeyInput}
                      onChange={(e) => setAdminKeyInput(e.target.value)}
                      placeholder="Masukkan ADMIN_KEY server..."
                      className="w-full rounded-xl border border-border bg-bg py-2 pl-9 pr-3 text-xs text-text focus:border-project-solid focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={unlocking || !adminKeyInput.trim()}
                    className="rounded-xl bg-project-solid px-4 py-2 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-50 cursor-pointer"
                  >
                    {unlocking ? 'Memverifikasi...' : 'Buka'}
                  </button>
                </div>
                {unlockError && <p className="text-xs text-red-500">{unlockError}</p>}
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onNavigateAuth}
                  className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                >
                  Login Akun Admin
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('local_storage')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                >
                  <HardDrive size={14} />
                  Inspeksi Local Storage
                </button>
              </div>
              <button
                type="button"
                onClick={onNavigateLanding}
                className="text-xs text-muted hover:text-text cursor-pointer"
              >
                Halaman Utama
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[235px_1fr]">
            {/* Sidebar Nav */}
            <aside className="space-y-4 rounded-2xl border border-border bg-surface p-3 h-fit shadow-card-rest">
              {NAV_GROUPS.map((group) => {
                const visibleItems = group.items.filter(
                  (tab) => session.authorized || tab.id === 'local_storage'
                );
                if (visibleItems.length === 0) return null;
                return (
                  <div key={group.title} className="space-y-1">
                    <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                      {group.title}
                    </p>
                    {visibleItems.map((tab) => {
                      const IconComp = tab.icon;
                      const isActive = activeTab === tab.id;
                      const count =
                        tab.id === 'local_storage'
                          ? localStorageRows.length
                          : tab.id === 'shares'
                            ? overviewData?.activeSharesCount
                            : overviewData?.counts?.[tab.id];
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.id);
                            setTableOffset(0);
                            setSharesOffset(0);
                            setLocalOffset(0);
                            setSortBy('');
                            setSearchQuery('');
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            isActive ? 'bg-project-solid text-white' : 'text-text hover:bg-bg'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <IconComp size={15} />
                            {tab.label}
                          </span>
                          {count !== undefined && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                isActive ? 'bg-white/20 text-white' : 'bg-bg text-muted'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {!session.authorized && (
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-muted hover:text-text cursor-pointer"
                >
                  Kembali ke Otorisasi
                </button>
              )}
            </aside>

            {/* Main Content */}
            <section className="min-w-0 space-y-4">
              {dataError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
                  {dataError}
                </div>
              )}

              {activeTab === 'overview' && session.authorized ? (
                renderOverview()
              ) : activeTab === 'shares' && session.authorized ? (
                renderSharesAudit()
              ) : activeTab === 'settings' && session.authorized ? (
                renderSystemSettings()
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold capitalize">
                        {ALL_TABS.find((t) => t.id === activeTab)?.label || activeTab}
                      </h2>
                      <p className="text-xs text-muted">
                        {activeTab === 'local_storage'
                          ? `${localStorageRows.length} key yuumotion di browser saat ini`
                          : `Total ${tableTotal} baris tersimpan di database`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeTab === 'users' && (
                        <button
                          type="button"
                          onClick={() => setCreateUserOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-project-solid px-3 py-1.5 text-xs font-semibold text-white hover:brightness-95 cursor-pointer"
                        >
                          <UserPlus size={14} />
                          Tambah User
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleExportCsv(
                            activeTab === 'local_storage' ? localStorageRows : tableRows,
                            activeTab
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text hover:bg-project-accent/40 cursor-pointer"
                      >
                        <DownloadSimple size={14} />
                        Export CSV
                      </button>
                      {activeTab !== 'local_storage' && (
                        <div className="relative w-full sm:w-64">
                          <MagnifyingGlass
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                          />
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => {
                              setSearchQuery(e.target.value);
                              setTableOffset(0);
                            }}
                            placeholder="Cari di semua kolom..."
                            className="w-full rounded-xl border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-text focus:border-project-solid focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  {renderTable()}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Row Detail JSON Modal */}
      {inspectRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setInspectRow(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-3">
                <h3 className="font-display text-sm font-bold">
                  Detail Data ({String(inspectRow.id || inspectRow.key || 'Record')})
                </h3>
                {(typeof inspectRow.contentHtml === 'string' ||
                  (typeof inspectRow.mimeType === 'string' && inspectRow.mimeType.startsWith('image/'))) && (
                  <div className="inline-flex rounded-lg border border-border bg-bg p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInspectMode('preview')}
                      className={`rounded-md px-2.5 py-0.5 font-medium cursor-pointer ${
                        inspectMode === 'preview' ? 'bg-project-solid text-white' : 'text-muted hover:text-text'
                      }`}
                    >
                      Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectMode('json')}
                      className={`rounded-md px-2.5 py-0.5 font-medium cursor-pointer ${
                        inspectMode === 'json' ? 'bg-project-solid text-white' : 'text-muted hover:text-text'
                      }`}
                    >
                      JSON Mentah
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="rounded-lg p-1 text-muted hover:bg-bg hover:text-text cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              {inspectMode === 'preview' && typeof inspectRow.contentHtml === 'string' ? (
                <iframe
                  title="Pratinjau Dokumen"
                  sandbox=""
                  srcDoc={`<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.6;padding:12px;color:#1e293b;margin:0}h1,h2,h3{margin-top:0.5em}pre{background:#f1f5f9;padding:8px;border-radius:6px;overflow:auto}</style></head><body>${inspectRow.contentHtml}</body></html>`}
                  className="h-80 w-full rounded-xl border border-border bg-white"
                />
              ) : inspectMode === 'preview' &&
                typeof inspectRow.mimeType === 'string' &&
                inspectRow.mimeType.startsWith('image/') &&
                typeof inspectRow.storageUrl === 'string' ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-bg p-4">
                  <img
                    src={inspectRow.storageUrl}
                    alt={String(inspectRow.fileName || 'Upload preview')}
                    className="max-h-72 rounded-lg object-contain"
                  />
                  <span className="text-xs text-muted">{String(inspectRow.fileName || '')}</span>
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-border bg-bg p-4 font-mono text-[11px] leading-relaxed text-text">
                  {JSON.stringify(inspectRow, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {createUserOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setCreateUserOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-modal space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Buat Akun Pengguna Baru</h3>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="rounded-lg p-1 text-muted hover:bg-bg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Nama Lengkap</label>
                <input
                  required
                  type="text"
                  value={newUserForm.name}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-text"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Email</label>
                <input
                  required
                  type="email"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-text"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Password (min. 6 karakter)</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, password: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-text"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs text-muted cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-project-solid px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Simpan Akun
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetPwTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setResetPwTarget(null)}
        >
          <form
            onSubmit={(e) => void handleResetPassword(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-modal space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Reset Password</h3>
              <button
                type="button"
                onClick={() => setResetPwTarget(null)}
                className="rounded-lg p-1 text-muted hover:bg-bg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-muted">
              Atur password baru untuk akun <strong className="text-text">{resetPwTarget.email}</strong>.
            </p>
            <input
              required
              minLength={6}
              type="password"
              value={resetPwValue}
              onChange={(e) => setResetPwValue(e.target.value)}
              placeholder="Password baru (min. 6 karakter)"
              className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-text"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetPwTarget(null)}
                className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs text-muted cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-project-solid px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
