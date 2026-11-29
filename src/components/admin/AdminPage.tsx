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
  type Icon
} from '@phosphor-icons/react';
import { apiClient, ApiError } from '../../services/apiClient';

interface AdminPageProps {
  onNavigateApp: () => void;
  onNavigateAuth: () => void;
  onNavigateLanding: () => void;
}

type AdminTab =
  | 'overview'
  | 'users'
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

const TABLE_TABS: Array<{
  id: AdminTab;
  label: string;
  icon: Icon;
}> = [
  { id: 'overview', label: 'Ringkasan', icon: ShieldCheck },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'workspaces', label: 'Workspaces', icon: Folders },
  { id: 'workspace_members', label: 'Members', icon: Users },
  { id: 'boards', label: 'Boards', icon: Kanban },
  { id: 'columns', label: 'Columns', icon: Columns },
  { id: 'cards', label: 'Cards', icon: CheckSquare },
  { id: 'pages', label: 'Pages', icon: FileText },
  { id: 'activities', label: 'Activities', icon: Pulse },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'uploads', label: 'Uploads', icon: UploadSimple },
  { id: 'local_storage', label: 'Local Storage', icon: HardDrive }
];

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
  onNavigateLanding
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
  const [overviewData, setOverviewData] = useState<{
    counts: Record<string, number>;
    totalUploadBytes: number;
    recentUsers: Record<string, unknown>[];
    recentActivities: Record<string, unknown>[];
  } | null>(null);

  const [tableRows, setTableRows] = useState<Record<string, unknown>[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tableOffset, setTableOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [inspectRow, setInspectRow] = useState<Record<string, unknown> | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [localStorageRows, setLocalStorageRows] = useState<Record<string, unknown>[]>([]);

  const PAGE_LIMIT = 50;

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
      } else {
        const res = await apiClient.admin.listTable(activeTab, {
          q: searchQuery.trim() || undefined,
          limit: PAGE_LIMIT,
          offset: tableOffset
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
  }, [activeTab, session.authorized, searchQuery, tableOffset, loadLocalStorageSnapshot]);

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
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal menjalankan seeder demo.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    if (activeTab === 'overview') return;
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
    } catch (err) {
      setDataError(err instanceof ApiError ? err.message : 'Gagal menghapus baris data.');
    }
  };

  const renderTable = () => {
    const rows = activeTab === 'local_storage' ? localStorageRows : tableRows;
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

    const columnsList =
      activeTab === 'local_storage'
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
                    {col}
                  </th>
                ))}
                <th className="whitespace-nowrap px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((row, idx) => {
                const rowId = String(row.id || row.key || idx);
                const isConfirming = confirmDeleteId === rowId;
                return (
                  <tr key={rowId} className="hover:bg-bg/40 transition-colors">
                    {columnsList.map((col) => (
                      <td key={col} className="max-w-[260px] truncate px-4 py-2.5 text-text">
                        {formatCell(row[col], col)}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectRow(row)}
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

        {activeTab !== 'local_storage' && tableTotal > PAGE_LIMIT && (
          <div className="flex items-center justify-between border-t border-border bg-bg/40 px-4 py-2.5 text-xs text-muted">
            <span>
              Menampilkan {tableOffset + 1} sampai {Math.min(tableOffset + PAGE_LIMIT, tableTotal)} dari {tableTotal} baris
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={tableOffset === 0}
                onClick={() => setTableOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <CaretLeft size={13} />
                Prev
              </button>
              <button
                type="button"
                disabled={tableOffset + PAGE_LIMIT >= tableTotal}
                onClick={() => setTableOffset((prev) => prev + PAGE_LIMIT)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <CaretRight size={13} />
              </button>
            </div>
          </div>
        )}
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

          <div className="flex items-center gap-2">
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
                  Halaman ini menampilkan seluruh data pengguna, workspace, board, kartu, dokumen, aktivitas, dan unggahan dari database server.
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
                  Tambahkan <code className="rounded bg-bg/80 px-1 py-0.5">ADMIN_EMAILS</code> (email admin dipisah koma) atau <code className="rounded bg-bg/80 px-1 py-0.5">ADMIN_KEY</code> pada environment server (misal di Wasmer dashboard atau file <code className="rounded bg-bg/80 px-1 py-0.5">.env</code>).
                </p>
              </div>
            ) : null}

            {session.hasKey && (
              <form onSubmit={(e) => void handleUnlock(e)} className="space-y-3">
                <label className="block text-xs font-semibold text-text">
                  Masuk dengan Admin Key
                </label>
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
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
            {/* Sidebar Nav */}
            <aside className="space-y-1 rounded-2xl border border-border bg-surface p-2.5 h-fit shadow-card-rest">
              {TABLE_TABS.filter((tab) => session.authorized || tab.id === 'local_storage').map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const count =
                  tab.id === 'local_storage'
                    ? localStorageRows.length
                    : overviewData?.counts?.[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setTableOffset(0);
                      setSearchQuery('');
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-project-solid text-white'
                        : 'text-text hover:bg-bg'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon size={15} />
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

              {!session.authorized && (
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="mt-2 w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-muted hover:text-text cursor-pointer"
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
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    {TABLE_TABS.filter((t) => t.id !== 'overview' && t.id !== 'local_storage').map((tab) => {
                      const Icon = tab.icon;
                      const val = overviewData?.counts?.[tab.id] ?? 0;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.id);
                            setTableOffset(0);
                          }}
                          className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-surface p-4 text-left shadow-card-rest hover:border-project-solid/50 transition-colors cursor-pointer"
                        >
                          <div className="flex w-full items-center justify-between text-muted">
                            <span className="text-[11px] font-semibold">{tab.label}</span>
                            <Icon size={15} />
                          </div>
                          <span className="font-display text-2xl font-bold text-text">{val}</span>
                          {tab.id === 'uploads' && overviewData && (
                            <span className="text-[11px] text-muted">
                              Total: {formatBytes(overviewData.totalUploadBytes)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest space-y-3">
                      <h2 className="font-display text-sm font-bold">Pengguna Terbaru</h2>
                      <div className="divide-y divide-border/60">
                        {(overviewData?.recentUsers || []).map((u) => (
                          <div
                            key={String(u.id)}
                            className="flex items-center justify-between py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-text">{String(u.name || '-')}</p>
                              <p className="text-[11px] text-muted">{String(u.email || '-')}</p>
                            </div>
                            <span className="text-[11px] text-muted">{formatTs(u.createdAt)}</span>
                          </div>
                        ))}
                        {(overviewData?.recentUsers || []).length === 0 && (
                          <p className="py-4 text-center text-xs text-muted">Belum ada pengguna terdaftar.</p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-border bg-surface p-4 shadow-card-rest space-y-3">
                      <h2 className="font-display text-sm font-bold">Aktivitas Terbaru</h2>
                      <div className="divide-y divide-border/60">
                        {(overviewData?.recentActivities || []).map((act) => (
                          <div
                            key={String(act.id)}
                            className="flex items-start justify-between gap-2 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-text truncate">
                                <span className="font-semibold">{String(act.userName || '-')}</span>: {String(act.summary || act.action || '-')}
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
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold capitalize">
                        {TABLE_TABS.find((t) => t.id === activeTab)?.label || activeTab}
                      </h2>
                      <p className="text-xs text-muted">
                        {activeTab === 'local_storage'
                          ? `${localStorageRows.length} key yuumotion di browser saat ini`
                          : `Total ${tableTotal} baris tersimpan di database`}
                      </p>
                    </div>
                    {activeTab !== 'local_storage' && (
                      <div className="relative w-full sm:w-72">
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
              <h3 className="font-display text-sm font-bold">
                Detail Data ({String(inspectRow.id || inspectRow.key || 'Record')})
              </h3>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="rounded-lg p-1 text-muted hover:bg-bg hover:text-text cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <pre className="whitespace-pre-wrap break-words rounded-xl border border-border bg-bg p-4 font-mono text-[11px] leading-relaxed text-text">
                {JSON.stringify(inspectRow, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
