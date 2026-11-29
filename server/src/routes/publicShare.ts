import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { boards, columns, cards, pages } from '../db/schema';
import { getSystemConfig } from '../lib/systemSettings';

export const publicShareRoutes = new Hono();

publicShareRoutes.get('/system-config', async (c) => {
  const config = await getSystemConfig();
  return c.json(config);
});

publicShareRoutes.get('/share/:token', async (c) => {
  const token = c.req.param('token');
  if (!token) return c.json({ error: 'Token tidak valid' }, 400);

  const [boardRow] = await db.select().from(boards).where(eq(boards.shareToken, token));
  if (boardRow) {
    const colRows = await db.select().from(columns).where(eq(columns.boardId, boardRow.id));
    const cardRows = await db.select().from(cards).where(eq(cards.boardId, boardRow.id));

    const cardsMap: Record<string, (typeof cardRows)[number]> = {};
    for (const card of cardRows) {
      cardsMap[card.id] = card;
    }

    return c.json({
      type: 'board',
      board: {
        id: boardRow.id,
        workspaceId: boardRow.workspaceId,
        title: boardRow.title,
        columns: colRows.sort((a, b) => a.order - b.order),
        cards: cardsMap,
        updatedAt: boardRow.updatedAt,
        shareToken: boardRow.shareToken || undefined
      }
    });
  }

  const [pageRow] = await db.select().from(pages).where(eq(pages.shareToken, token));
  if (pageRow) {
    return c.json({
      type: 'page',
      page: {
        id: pageRow.id,
        workspaceId: pageRow.workspaceId,
        title: pageRow.title,
        icon: pageRow.icon || undefined,
        coverImage: pageRow.coverImage || undefined,
        contentHtml: pageRow.contentHtml,
        parentId: pageRow.parentId || undefined,
        createdAt: pageRow.createdAt,
        updatedAt: pageRow.updatedAt,
        shareToken: pageRow.shareToken || undefined
      }
    });
  }

  return c.json({ error: 'Tautan publik tidak ditemukan' }, 404);
});
