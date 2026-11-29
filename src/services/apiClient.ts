import { NotificationItem } from '../types/board';

// Klien API terpadu dengan dukungan cookie session & fallback graceful ke mode lokal
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {})
    }
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errBody.error || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const apiClient = {
  health: () => request<{ ok: boolean; runtime: string }>('/health'),
  systemConfig: () =>
    request<{
      broadcast: { enabled: boolean; message: string; tone: 'info' | 'warning' | 'success' };
      featureFlags: {
        focusTimer: boolean;
        dailyHabits: boolean;
        publicSharing: boolean;
        docsToKanban: boolean;
        registration: boolean;
      };
    }>('/public/system-config'),

  auth: {
    me: () => request<{ user: unknown }>('/auth/me'),
    login: (email: string, password: string) =>
      request<{ user: unknown }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      }),
    register: (name: string, email: string, password: string) =>
      request<{ user: unknown }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      }),
    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' })
  },

  workspaces: {
    list: () => request<{ workspaces: unknown[] }>('/workspaces'),
    create: (name: string, icon: string) =>
      request('/workspaces', { method: 'POST', body: JSON.stringify({ name, icon }) }),
    update: (id: string, data: { name?: string; icon?: string; joinPolicy?: string }) =>
      request(`/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/workspaces/${id}`, { method: 'DELETE' })
  },

  boards: {
    create: (workspaceId: string, title: string) =>
      request('/boards', { method: 'POST', body: JSON.stringify({ workspaceId, title }) }),
    remove: (id: string) => request(`/boards/${id}`, { method: 'DELETE' }),
    createCard: (boardId: string, data: { columnId: string; title: string; priority?: string }) =>
      request(`/boards/${boardId}/cards`, { method: 'POST', body: JSON.stringify(data) }),
    updateCard: (cardId: string, data: Record<string, unknown>) =>
      request(`/boards/cards/${cardId}`, { method: 'PATCH', body: JSON.stringify(data) })
  },

  pages: {
    create: (data: { workspaceId: string; title?: string; contentHtml?: string; parentId?: string | null; icon?: string }) =>
      request<{ id: string; parentId: string | null; updatedAt: number }>('/pages', {
        method: 'POST',
        body: JSON.stringify(data)
      }),
    update: (
      id: string,
      data: { title?: string; contentHtml?: string; shareToken?: string | null; parentId?: string | null; icon?: string; coverImage?: string | null }
    ) => request(`/pages/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: string) => request(`/pages/${id}`, { method: 'DELETE' })
  },

  notifications: {
    list: () => request<{ notifications: NotificationItem[] }>('/notifications'),
    create: (payload: Omit<NotificationItem, 'id' | 'isRead' | 'createdAt'>) =>
      request<{ notification: NotificationItem }>('/notifications', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    markRead: (id: string) => request<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () => request<{ ok: boolean }>('/notifications/read-all', { method: 'POST' })
  },

  uploads: {
    uploadFile: (file: File, workspaceId?: string) => {
      const form = new FormData();
      form.append('file', file);
      if (workspaceId) form.append('workspaceId', workspaceId);
      return request<{ id: string; url: string; name: string; mimeType: string; size: number }>(
        '/uploads',
        { method: 'POST', body: form }
      );
    }
  },

  admin: {
    session: () =>
      request<{
        authorized: boolean;
        configured: boolean;
        mode: 'email' | 'key' | 'unconfigured';
        email?: string;
        hasKey: boolean;
        hasEmails: boolean;
      }>('/admin/session'),
    unlock: (key: string) =>
      request<{ ok: boolean; mode: string }>('/admin/unlock', {
        method: 'POST',
        body: JSON.stringify({ key })
      }),
    lock: () => request<{ ok: boolean }>('/admin/lock', { method: 'POST' }),
    overview: () =>
      request<{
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
      }>('/admin/overview'),
    listTable: (
      table: string,
      params?: { q?: string; limit?: number; offset?: number; sortBy?: string; sortDir?: 'asc' | 'desc' }
    ) => {
      const sp = new URLSearchParams();
      if (params?.q) sp.set('q', params.q);
      if (params?.limit) sp.set('limit', String(params.limit));
      if (params?.offset !== undefined) sp.set('offset', String(params.offset));
      if (params?.sortBy) sp.set('sortBy', params.sortBy);
      if (params?.sortDir) sp.set('sortDir', params.sortDir);
      const qs = sp.toString();
      return request<{
        table: string;
        total: number;
        limit: number;
        offset: number;
        rows: Record<string, unknown>[];
      }>(`/admin/data/${encodeURIComponent(table)}${qs ? `?${qs}` : ''}`);
    },
    exportAll: () =>
      request<{ exportedAt: string; tables: Record<string, Record<string, unknown>[]> }>('/admin/export'),
    seedDemo: (force = true) =>
      request<{ seeded: boolean; reason?: string; counts: Record<string, number> }>('/admin/seed', {
        method: 'POST',
        body: JSON.stringify({ force })
      }),
    createUser: (data: { name: string; email: string; password: string }) =>
      request<{ ok: boolean; id: string; email: string; name: string }>('/admin/users', {
        method: 'POST',
        body: JSON.stringify(data)
      }),
    setUserStatus: (id: string, status: 'active' | 'suspended') =>
      request<{ ok: boolean; id: string; status: string }>(`/admin/users/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      }),
    resetUserPassword: (id: string, password: string) =>
      request<{ ok: boolean; id: string }>(`/admin/users/${encodeURIComponent(id)}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password })
      }),
    listShares: (params?: { q?: string; limit?: number; offset?: number }) => {
      const sp = new URLSearchParams();
      if (params?.q) sp.set('q', params.q);
      if (params?.limit) sp.set('limit', String(params.limit));
      if (params?.offset !== undefined) sp.set('offset', String(params.offset));
      const qs = sp.toString();
      return request<{
        total: number;
        limit: number;
        offset: number;
        shares: Array<{
          id: string;
          entityType: 'board' | 'page';
          title: string;
          workspaceId: string;
          workspaceName: string;
          shareToken: string;
          updatedAt: number;
        }>;
      }>(`/admin/shares${qs ? `?${qs}` : ''}`);
    },
    revokeShare: (entityType: 'board' | 'page', id: string) =>
      request<{ ok: boolean }>(`/admin/shares/${entityType}/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      }),
    getSettings: () =>
      request<{
        broadcast: { enabled: boolean; message: string; tone: 'info' | 'warning' | 'success' };
        featureFlags: {
          focusTimer: boolean;
          dailyHabits: boolean;
          publicSharing: boolean;
          docsToKanban: boolean;
          registration: boolean;
        };
      }>('/admin/settings'),
    saveSettings: (payload: {
      broadcast?: { enabled: boolean; message: string; tone: 'info' | 'warning' | 'success' };
      featureFlags?: {
        focusTimer: boolean;
        dailyHabits: boolean;
        publicSharing: boolean;
        docsToKanban: boolean;
        registration: boolean;
      };
    }) =>
      request('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    deleteRow: (table: string, id: string) =>
      request<{ ok: boolean; table: string; id: string }>(
        `/admin/data/${encodeURIComponent(table)}/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      )
  }
};
