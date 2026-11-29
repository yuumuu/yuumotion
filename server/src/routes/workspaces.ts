import { Hono } from 'hono';
import { eq, and } from 'drizzle-orm';
import { db } from '../db';
import { workspaces, workspaceMembers, boards, columns, cards, pages, users } from '../db/schema';
import { requireAuth, AuthPayload, AppEnv, checkWorkspaceRole, isSystemAdminEmail } from '../middleware/auth';
import { broadcastWorkspaceEvent } from './events';

export const workspaceRoutes = new Hono<AppEnv>();

workspaceRoutes.use('*', requireAuth);

workspaceRoutes.get('/', async (c) => {
  const auth = c.get('user') as AuthPayload;
  const isSysAdmin = isSystemAdminEmail(auth.email);
  const memberships = await db
    .select()
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, auth.sub));
  const roleByWorkspace = new Map(memberships.map((m) => [m.workspaceId, m.role]));

  const targetWorkspaces = isSysAdmin
    ? await db.select().from(workspaces)
    : (
        await Promise.all(
          memberships.map((m) =>
            db.select().from(workspaces).where(eq(workspaces.id, m.workspaceId)).limit(1)
          )
        )
      )
        .map((rows) => rows[0])
        .filter((ws): ws is NonNullable<typeof ws> => Boolean(ws));

  const allUsers = await db
    .select({ id: users.id, name: users.name, email: users.email, avatar: users.avatar, color: users.color })
    .from(users);
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const results = [];
  for (const ws of targetWorkspaces) {
    const wsBoards = await db.select().from(boards).where(eq(boards.workspaceId, ws.id));
    const hydratedBoards = [];
    for (const b of wsBoards) {
      const bCols = await db.select().from(columns).where(eq(columns.boardId, b.id));
      const bCards = await db.select().from(cards).where(eq(cards.boardId, b.id));
      const cardsMap = Object.fromEntries(bCards.map((card) => [card.id, card]));
      hydratedBoards.push({ ...b, columns: bCols, cards: cardsMap });
    }
    const wsPages = await db.select().from(pages).where(eq(pages.workspaceId, ws.id));
    const rawMembers = await db.select().from(workspaceMembers).where(eq(workspaceMembers.workspaceId, ws.id));
    const wsMembers = rawMembers.map((m) => {
      const u = userMap.get(m.userId);
      return {
        id: m.userId,
        name: u?.name || 'Member',
        email: u?.email,
        avatar: u?.avatar || 'M',
        color: u?.color || '#6366F1',
        role: m.role,
        joinedAt: m.joinedAt
      };
    });
    const currentRole = roleByWorkspace.get(ws.id) || 'viewer';
    results.push({
      ...ws,
      currentRole,
      isSystemAdminView: isSysAdmin && !roleByWorkspace.has(ws.id),
      members: wsMembers,
      boards: hydratedBoards,
      pages: wsPages
    });
  }

  return c.json({ workspaces: results });
});

workspaceRoutes.post('/', async (c) => {
  const auth = c.get('user') as AuthPayload;
  const body = await c.req.json<{ name?: string; icon?: string; joinPolicy?: string }>();
  const name = (body.name || 'Workspace Baru').trim();
  const icon = body.icon || '🚀';
  const now = Date.now();
  const wsId = `ws-${crypto.randomUUID()}`;

  await db.insert(workspaces).values({
    id: wsId,
    name,
    icon,
    ownerId: auth.sub,
    joinPolicy: body.joinPolicy || 'invite',
    createdAt: now,
    updatedAt: now
  });

  await db.insert(workspaceMembers).values({
    id: `wm-${crypto.randomUUID()}`,
    workspaceId: wsId,
    userId: auth.sub,
    role: 'owner',
    joinedAt: now
  });

  return c.json({ id: wsId, name, icon, ownerId: auth.sub, currentRole: 'owner' }, 201);
});

workspaceRoutes.patch('/:id', async (c) => {
  const auth = c.get('user') as AuthPayload;
  const wsId = c.req.param('id');
  const allowed = await checkWorkspaceRole(auth.sub, wsId, 'admin');
  if (!allowed) {
    return c.json({ error: 'Forbidden: hanya admin atau owner yang dapat mengubah workspace.' }, 403);
  }
  const body = await c.req.json<{ name?: string; icon?: string; joinPolicy?: string }>();
  const now = Date.now();

  await db
    .update(workspaces)
    .set({
      ...(body.name ? { name: body.name.trim() } : {}),
      ...(body.icon ? { icon: body.icon } : {}),
      ...(body.joinPolicy ? { joinPolicy: body.joinPolicy } : {}),
      updatedAt: now
    })
    .where(eq(workspaces.id, wsId));

  broadcastWorkspaceEvent(wsId, { type: 'WORKSPACE_UPDATED', workspaceId: wsId, updatedAt: now });
  return c.json({ ok: true });
});

workspaceRoutes.delete('/:id', async (c) => {
  const auth = c.get('user') as AuthPayload;
  const wsId = c.req.param('id');

  const existing = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, wsId), eq(workspaces.ownerId, auth.sub)))
    .limit(1);

  if (!existing[0]) {
    return c.json({ error: 'Hanya owner yang dapat menghapus workspace.' }, 403);
  }

  await db.delete(workspaceMembers).where(eq(workspaceMembers.workspaceId, wsId));
  await db.delete(boards).where(eq(boards.workspaceId, wsId));
  await db.delete(pages).where(eq(pages.workspaceId, wsId));
  await db.delete(workspaces).where(eq(workspaces.id, wsId));

  return c.json({ ok: true });
});
