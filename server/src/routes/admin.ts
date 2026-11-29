import { Hono, Context } from 'hono';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { setCookie, deleteCookie } from 'hono/cookie';
import { desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { seedDatabase } from '../db/seed';
import { getSystemConfig, saveSystemConfig, SystemConfigPayload } from '../lib/systemSettings';
import {
  users,
  workspaces,
  workspaceMembers,
  boards,
  columns,
  cards,
  pages,
  activities,
  notifications,
  uploads
} from '../db/schema';
import {
  ADMIN_SESSION_COOKIE_NAME,
  getConfiguredAdminEmails,
  rateLimitAuth,
  requireSystemAdmin,
  resolveSystemAdminAccess,
  signAdminSessionToken
} from '../middleware/auth';

export const adminRoutes = new Hono();

const adminCookieOpts = {
  httpOnly: true,
  sameSite: 'Lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24,
  secure: process.env.NODE_ENV === 'production'
};

function safeCompareSecret(input: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(input).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function recordAdminAudit(c: Context, action: string, summary: string): Promise<void> {
  try {
    const access = await resolveSystemAdminAccess(c);
    await db.insert(activities).values({
      id: `act-adm-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: 'system-admin',
      boardId: null,
      cardId: null,
      userId: 'system-admin',
      userName: access.email || 'Admin Key',
      action: `admin_${action}`,
      summary,
      createdAt: Date.now()
    });
  } catch {
    // Jangan gagalkan aksi utama jika pencatatan log mengalami gangguan
  }
}

async function isSelfAdminUser(c: Context, targetUserId: string): Promise<boolean> {
  const access = await resolveSystemAdminAccess(c);
  if (!access.email) return false;
  const rows = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);
  return (rows[0]?.email || '').trim().toLowerCase() === access.email.trim().toLowerCase();
}

adminRoutes.get('/session', async (c) => {
  const access = await resolveSystemAdminAccess(c);
  return c.json({
    ...access,
    hasKey: Boolean(process.env.ADMIN_KEY && process.env.ADMIN_KEY.trim().length > 0),
    hasEmails: getConfiguredAdminEmails().length > 0
  });
});

adminRoutes.post('/unlock', rateLimitAuth(10, 60_000), async (c) => {
  const expectedKey = (process.env.ADMIN_KEY || '').trim();
  if (!expectedKey) {
    return c.json({ error: 'ADMIN_KEY belum dikonfigurasi di server.' }, 503);
  }

  const body = await c.req.json<{ key?: string }>().catch(() => ({ key: '' }));
  const provided = (body.key || '').trim();
  if (!provided || !safeCompareSecret(provided, expectedKey)) {
    return c.json({ error: 'Admin Key tidak valid.' }, 401);
  }

  const token = await signAdminSessionToken();
  setCookie(c, ADMIN_SESSION_COOKIE_NAME, token, adminCookieOpts);
  return c.json({ ok: true, mode: 'key' });
});

adminRoutes.post('/lock', (c) => {
  deleteCookie(c, ADMIN_SESSION_COOKIE_NAME, { path: '/' });
  return c.json({ ok: true });
});

adminRoutes.use('*', requireSystemAdmin);

const safeUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  status: users.status,
  oauthProvider: users.oauthProvider,
  oauthId: users.oauthId,
  avatar: users.avatar,
  color: users.color,
  createdAt: users.createdAt
};

async function fetchTableRows(table: string): Promise<Record<string, unknown>[] | null> {
  switch (table) {
    case 'users':
      return (await db.select(safeUserColumns).from(users).orderBy(desc(users.createdAt))) as Record<string, unknown>[];
    case 'workspaces':
      return (await db.select().from(workspaces).orderBy(desc(workspaces.updatedAt))) as Record<string, unknown>[];
    case 'workspace_members':
      return (await db.select().from(workspaceMembers).orderBy(desc(workspaceMembers.joinedAt))) as Record<string, unknown>[];
    case 'boards':
      return (await db.select().from(boards).orderBy(desc(boards.updatedAt))) as Record<string, unknown>[];
    case 'columns':
      return (await db.select().from(columns).orderBy(desc(columns.updatedAt))) as Record<string, unknown>[];
    case 'cards':
      return (await db.select().from(cards).orderBy(desc(cards.updatedAt))) as Record<string, unknown>[];
    case 'pages':
      return (await db.select().from(pages).orderBy(desc(pages.updatedAt))) as Record<string, unknown>[];
    case 'activities':
      return (await db.select().from(activities).orderBy(desc(activities.createdAt))) as Record<string, unknown>[];
    case 'notifications':
      return (await db.select().from(notifications).orderBy(desc(notifications.createdAt))) as Record<string, unknown>[];
    case 'uploads':
      return (await db.select().from(uploads).orderBy(desc(uploads.createdAt))) as Record<string, unknown>[];
    default:
      return null;
  }
}

adminRoutes.get('/overview', async (c) => {
  const [
    usersCount,
    workspacesCount,
    membersCount,
    boardsCount,
    columnsCount,
    cardsCount,
    pagesCount,
    activitiesCount,
    notificationsCount,
    uploadsStats,
    recentUsers,
    recentActivities,
    allCards,
    allMembers,
    allPages,
    allUsersDates,
    allActivitiesDates,
    sharedBoards,
    sharedPages
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(users),
    db.select({ count: sql<number>`count(*)` }).from(workspaces),
    db.select({ count: sql<number>`count(*)` }).from(workspaceMembers),
    db.select({ count: sql<number>`count(*)` }).from(boards),
    db.select({ count: sql<number>`count(*)` }).from(columns),
    db.select({ count: sql<number>`count(*)` }).from(cards),
    db.select({ count: sql<number>`count(*)` }).from(pages),
    db.select({ count: sql<number>`count(*)` }).from(activities),
    db.select({ count: sql<number>`count(*)` }).from(notifications),
    db.select({ count: sql<number>`count(*)`, totalBytes: sql<number>`coalesce(sum(${uploads.size}), 0)` }).from(uploads),
    db.select(safeUserColumns).from(users).orderBy(desc(users.createdAt)).limit(8),
    db.select().from(activities).orderBy(desc(activities.createdAt)).limit(12),
    db.select({ priority: cards.priority, updatedAt: cards.updatedAt }).from(cards),
    db.select({ role: workspaceMembers.role }).from(workspaceMembers),
    db.select({ createdAt: pages.createdAt }).from(pages),
    db.select({ createdAt: users.createdAt }).from(users),
    db.select({ createdAt: activities.createdAt }).from(activities),
    db.select({ count: sql<number>`count(*)` }).from(boards).where(isNotNull(boards.shareToken)),
    db.select({ count: sql<number>`count(*)` }).from(pages).where(isNotNull(pages.shareToken))
  ]);

  const priorityBreakdown = { urgent: 0, high: 0, medium: 0, low: 0 };
  for (const row of allCards) {
    const p = (row.priority || 'medium') as keyof typeof priorityBreakdown;
    if (p in priorityBreakdown) priorityBreakdown[p] += 1;
  }

  const roleBreakdown = { owner: 0, admin: 0, member: 0, viewer: 0 };
  for (const row of allMembers) {
    const r = (row.role || 'member') as keyof typeof roleBreakdown;
    if (r in roleBreakdown) roleBreakdown[r] += 1;
  }

  // Seri aktivitas 7 hari terakhir
  const dayMs = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const seriesMap = new Map<string, { date: string; label: string; users: number; cards: number; pages: number; activities: number }>();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now - i * dayMs);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' });
    seriesMap.set(key, { date: key, label, users: 0, cards: 0, pages: 0, activities: 0 });
  }
  const bucketDate = (ts: number, field: 'users' | 'cards' | 'pages' | 'activities') => {
    if (!ts) return;
    const key = new Date(ts).toISOString().slice(0, 10);
    const bucket = seriesMap.get(key);
    if (bucket) bucket[field] += 1;
  };
  allUsersDates.forEach((u) => bucketDate(u.createdAt, 'users'));
  allCards.forEach((card) => bucketDate(card.updatedAt, 'cards'));
  allPages.forEach((p) => bucketDate(p.createdAt, 'pages'));
  allActivitiesDates.forEach((a) => bucketDate(a.createdAt, 'activities'));

  return c.json({
    counts: {
      users: Number(usersCount[0]?.count || 0),
      workspaces: Number(workspacesCount[0]?.count || 0),
      workspace_members: Number(membersCount[0]?.count || 0),
      boards: Number(boardsCount[0]?.count || 0),
      columns: Number(columnsCount[0]?.count || 0),
      cards: Number(cardsCount[0]?.count || 0),
      pages: Number(pagesCount[0]?.count || 0),
      activities: Number(activitiesCount[0]?.count || 0),
      notifications: Number(notificationsCount[0]?.count || 0),
      uploads: Number(uploadsStats[0]?.count || 0)
    },
    totalUploadBytes: Number(uploadsStats[0]?.totalBytes || 0),
    activeSharesCount: Number(sharedBoards[0]?.count || 0) + Number(sharedPages[0]?.count || 0),
    priorityBreakdown,
    roleBreakdown,
    activitySeries: Array.from(seriesMap.values()),
    recentUsers,
    recentActivities
  });
});

adminRoutes.get('/data/:table', async (c) => {
  const table = c.req.param('table');
  const rows = await fetchTableRows(table);
  if (!rows) {
    return c.json({ error: `Tabel '${table}' tidak dikenal.` }, 404);
  }

  const q = (c.req.query('q') || '').trim().toLowerCase();
  const sortBy = (c.req.query('sortBy') || '').trim();
  const sortDir = c.req.query('sortDir') === 'asc' ? 1 : -1;
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 50), 1), 200);
  const offset = Math.max(Number(c.req.query('offset') || 0), 0);

  const filtered = q
    ? rows.filter((row) =>
        Object.values(row).some((val) => {
          if (val === null || val === undefined) return false;
          const str = typeof val === 'string' ? val : JSON.stringify(val);
          return str.toLowerCase().includes(q);
        })
      )
    : rows;

  const sorted =
    sortBy && filtered.length > 0 && sortBy in filtered[0]
      ? [...filtered].sort((a, b) => {
          const va = a[sortBy];
          const vb = b[sortBy];
          if (va === vb) return 0;
          if (va === null || va === undefined) return 1;
          if (vb === null || vb === undefined) return -1;
          if (typeof va === 'number' && typeof vb === 'number') {
            return (va - vb) * sortDir;
          }
          return String(va).localeCompare(String(vb)) * sortDir;
        })
      : filtered;

  return c.json({
    table,
    total: sorted.length,
    limit,
    offset,
    rows: sorted.slice(offset, offset + limit)
  });
});

adminRoutes.post('/seed', async (c) => {
  const body = await c.req.json<{ force?: boolean }>().catch(() => ({ force: false }));
  const result = await seedDatabase({ force: body.force ?? true });
  await recordAdminAudit(c, 'seed_demo', 'Menjalankan seeder data demo database');
  return c.json(result);
});

// Manajemen Akun Pengguna Langsung
adminRoutes.post('/users', async (c) => {
  const body = await c.req.json<{ name?: string; email?: string; password?: string }>();
  const name = (body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (!name || !email || password.length < 6) {
    return c.json({ error: 'Nama, email valid, dan password minimal 6 karakter wajib diisi.' }, 400);
  }
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    return c.json({ error: 'Email sudah terdaftar.' }, 409);
  }

  const id = `usr-${crypto.randomUUID()}`;
  const passwordHash = await bcrypt.hash(password, 10);
  await db.insert(users).values({
    id,
    name,
    email,
    passwordHash,
    avatar: name.charAt(0).toUpperCase(),
    color: '#6366F1',
    status: 'active',
    createdAt: Date.now()
  });

  await recordAdminAudit(c, 'create_user', `Membuat akun pengguna baru: ${email}`);
  return c.json({ ok: true, id, email, name }, 201);
});

adminRoutes.patch('/users/:id/status', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ status?: string }>();
  const nextStatus = body.status === 'suspended' ? 'suspended' : 'active';
  if (nextStatus === 'suspended' && (await isSelfAdminUser(c, id))) {
    return c.json({ error: 'Tidak dapat menonaktifkan akun admin yang sedang Anda gunakan.' }, 400);
  }
  await db.update(users).set({ status: nextStatus }).where(eq(users.id, id));
  await recordAdminAudit(c, 'user_status', `Mengubah status user ${id} menjadi ${nextStatus}`);
  return c.json({ ok: true, id, status: nextStatus });
});

adminRoutes.post('/users/:id/reset-password', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ password?: string }>();
  const password = body.password || '';
  if (password.length < 6) {
    return c.json({ error: 'Password baru minimal 6 karakter.' }, 400);
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await db.update(users).set({ passwordHash }).where(eq(users.id, id));
  await recordAdminAudit(c, 'reset_password', `Mereset password untuk user ${id}`);
  return c.json({ ok: true, id });
});

// Audit Tautan Publik (Share Links)
adminRoutes.get('/shares', async (c) => {
  const [wsRows, sharedBoards, sharedPages] = await Promise.all([
    db.select({ id: workspaces.id, name: workspaces.name }).from(workspaces),
    db.select().from(boards).where(isNotNull(boards.shareToken)),
    db.select().from(pages).where(isNotNull(pages.shareToken))
  ]);
  const wsMap = new Map(wsRows.map((w) => [w.id, w.name]));

  const items = [
    ...sharedBoards.map((b) => ({
      id: b.id,
      entityType: 'board' as const,
      title: b.title,
      workspaceId: b.workspaceId,
      workspaceName: wsMap.get(b.workspaceId) || b.workspaceId,
      shareToken: b.shareToken,
      updatedAt: b.updatedAt
    })),
    ...sharedPages.map((p) => ({
      id: p.id,
      entityType: 'page' as const,
      title: p.title,
      workspaceId: p.workspaceId,
      workspaceName: wsMap.get(p.workspaceId) || p.workspaceId,
      shareToken: p.shareToken,
      updatedAt: p.updatedAt
    }))
  ].sort((a, b) => b.updatedAt - a.updatedAt);

  const q = (c.req.query('q') || '').trim().toLowerCase();
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 25), 1), 200);
  const offset = Math.max(Number(c.req.query('offset') || 0), 0);
  const filtered = q
    ? items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.workspaceName.toLowerCase().includes(q) ||
          String(item.shareToken || '').toLowerCase().includes(q)
      )
    : items;

  return c.json({
    total: filtered.length,
    limit,
    offset,
    shares: filtered.slice(offset, offset + limit)
  });
});

adminRoutes.delete('/shares/:entityType/:id', async (c) => {
  const entityType = c.req.param('entityType');
  const id = c.req.param('id');
  if (entityType === 'board') {
    await db.update(boards).set({ shareToken: null }).where(eq(boards.id, id));
    await recordAdminAudit(c, 'revoke_share', `Mencabut tautan publik board ${id}`);
    return c.json({ ok: true, entityType, id });
  }
  if (entityType === 'page') {
    await db.update(pages).set({ shareToken: null }).where(eq(pages.id, id));
    await recordAdminAudit(c, 'revoke_share', `Mencabut tautan publik halaman ${id}`);
    return c.json({ ok: true, entityType, id });
  }
  return c.json({ error: 'Tipe entitas share tidak valid.' }, 400);
});

// System Broadcast & Feature Flags
adminRoutes.get('/settings', async (c) => {
  const config = await getSystemConfig();
  return c.json(config);
});

adminRoutes.put('/settings', async (c) => {
  const body = await c.req.json<Partial<SystemConfigPayload>>();
  const updated = await saveSystemConfig(body);
  await recordAdminAudit(c, 'update_settings', 'Memperbarui system broadcast / feature flags');
  return c.json(updated);
});

adminRoutes.get('/export', async (c) => {
  const tableNames = [
    'users',
    'workspaces',
    'workspace_members',
    'boards',
    'columns',
    'cards',
    'pages',
    'activities',
    'notifications',
    'uploads'
  ];

  const entries = await Promise.all(
    tableNames.map(async (name) => [name, (await fetchTableRows(name)) || []] as const)
  );

  return c.json({
    exportedAt: new Date().toISOString(),
    tables: Object.fromEntries(entries)
  });
});

adminRoutes.delete('/data/:table/:id', async (c) => {
  const table = c.req.param('table');
  const id = c.req.param('id');

  switch (table) {
    case 'users': {
      if (await isSelfAdminUser(c, id)) {
        return c.json({ error: 'Tidak dapat menghapus akun admin yang sedang Anda gunakan.' }, 400);
      }
      await db.delete(workspaceMembers).where(eq(workspaceMembers.userId, id));
      await db.delete(users).where(eq(users.id, id));
      break;
    }
    case 'workspaces': {
      const wsBoards = await db.select({ id: boards.id }).from(boards).where(eq(boards.workspaceId, id));
      const boardIds = wsBoards.map((b) => b.id);
      if (boardIds.length > 0) {
        await db.delete(cards).where(inArray(cards.boardId, boardIds));
        await db.delete(columns).where(inArray(columns.boardId, boardIds));
        await db.delete(boards).where(inArray(boards.id, boardIds));
      }
      await db.delete(pages).where(eq(pages.workspaceId, id));
      await db.delete(workspaceMembers).where(eq(workspaceMembers.workspaceId, id));
      await db.delete(notifications).where(eq(notifications.workspaceId, id));
      await db.delete(activities).where(eq(activities.workspaceId, id));
      await db.delete(workspaces).where(eq(workspaces.id, id));
      break;
    }
    case 'workspace_members':
      await db.delete(workspaceMembers).where(eq(workspaceMembers.id, id));
      break;
    case 'boards':
      await db.delete(cards).where(eq(cards.boardId, id));
      await db.delete(columns).where(eq(columns.boardId, id));
      await db.delete(boards).where(eq(boards.id, id));
      break;
    case 'columns':
      await db.delete(cards).where(eq(cards.columnId, id));
      await db.delete(columns).where(eq(columns.id, id));
      break;
    case 'cards':
      await db.delete(cards).where(eq(cards.id, id));
      break;
    case 'pages':
      await db.delete(pages).where(eq(pages.id, id));
      break;
    case 'activities':
      await db.delete(activities).where(eq(activities.id, id));
      break;
    case 'notifications':
      await db.delete(notifications).where(eq(notifications.id, id));
      break;
    case 'uploads':
      await db.delete(uploads).where(eq(uploads.id, id));
      break;
    default:
      return c.json({ error: `Tabel '${table}' tidak mendukung penghapusan.` }, 400);
  }

  await recordAdminAudit(c, 'delete_row', `Menghapus baris ${id} dari tabel ${table}`);
  return c.json({ ok: true, table, id });
});
