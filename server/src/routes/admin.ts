import { Hono } from 'hono';
import crypto from 'node:crypto';
import { setCookie, deleteCookie } from 'hono/cookie';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db';
import { seedDatabase } from '../db/seed';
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
    recentActivities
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
    db.select().from(activities).orderBy(desc(activities.createdAt)).limit(12)
  ]);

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

  return c.json({
    table,
    total: filtered.length,
    limit,
    offset,
    rows: filtered.slice(offset, offset + limit)
  });
});

adminRoutes.post('/seed', async (c) => {
  const body = await c.req.json<{ force?: boolean }>().catch(() => ({ force: false }));
  const result = await seedDatabase({ force: body.force ?? true });
  return c.json(result);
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

  return c.json({ ok: true, table, id });
});
