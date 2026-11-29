import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { db } from './index';
import {
  users,
  workspaces,
  workspaceMembers,
  boards,
  columns,
  cards,
  pages,
  notifications,
  activities,
  uploads
} from './schema';

export interface SeedResult {
  seeded: boolean;
  reason?: string;
  counts: Record<string, number>;
}

/**
 * Mengisi data contoh realistis untuk seluruh 10 tabel apabila database workspace masih kosong
 * atau ketika dipicu manual dari Admin Console (force = true).
 */
export async function seedDatabase(options?: { force?: boolean }): Promise<SeedResult> {
  const existingWs = await db.select({ count: sql<number>`count(*)` }).from(workspaces);
  const wsCount = Number(existingWs[0]?.count || 0);

  if (wsCount > 0 && !options?.force) {
    return {
      seeded: false,
      reason: 'Database sudah memiliki workspace.',
      counts: {}
    };
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const isoDate = (offsetDays: number) => new Date(now + offsetDays * dayMs).toISOString().slice(0, 10);

  const demoPassHash = await bcrypt.hash('DemoUser123!', 10);

  const rinaId = 'usr-seed-rina';
  const bimaId = 'usr-seed-bima';
  const sariId = 'usr-seed-sari';

  await db
    .insert(users)
    .values([
      {
        id: rinaId,
        name: 'Rina Kusuma',
        email: 'rina@yuumotion.app',
        passwordHash: demoPassHash,
        avatar: 'R',
        color: '#6366F1',
        createdAt: now - 14 * dayMs
      },
      {
        id: bimaId,
        name: 'Bima Pratama',
        email: 'bima@yuumotion.app',
        passwordHash: demoPassHash,
        avatar: 'B',
        color: '#10B981',
        createdAt: now - 10 * dayMs
      },
      {
        id: sariId,
        name: 'Sari Dewi',
        email: 'sari@yuumotion.app',
        passwordHash: demoPassHash,
        avatar: 'S',
        color: '#F59E0B',
        createdAt: now - 6 * dayMs
      }
    ])
    .onDuplicateKeyUpdate({ set: { name: sql`VALUES(name)` } });

  const wsProductId = 'ws-seed-product';
  const wsOpsId = 'ws-seed-ops';

  await db
    .insert(workspaces)
    .values([
      {
        id: wsProductId,
        name: 'Yuumotion Product HQ',
        icon: '🚀',
        ownerId: rinaId,
        joinPolicy: 'invite',
        createdAt: now - 12 * dayMs,
        updatedAt: now - 3600_000
      },
      {
        id: wsOpsId,
        name: 'Operasional & Konten',
        icon: '📚',
        ownerId: bimaId,
        joinPolicy: 'invite',
        createdAt: now - 8 * dayMs,
        updatedAt: now - 7200_000
      }
    ])
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });

  await db
    .insert(workspaceMembers)
    .values([
      { id: 'wm-seed-1', workspaceId: wsProductId, userId: rinaId, role: 'owner', joinedAt: now - 12 * dayMs },
      { id: 'wm-seed-2', workspaceId: wsProductId, userId: bimaId, role: 'admin', joinedAt: now - 10 * dayMs },
      { id: 'wm-seed-3', workspaceId: wsProductId, userId: sariId, role: 'member', joinedAt: now - 6 * dayMs },
      { id: 'wm-seed-4', workspaceId: wsOpsId, userId: bimaId, role: 'owner', joinedAt: now - 8 * dayMs },
      { id: 'wm-seed-5', workspaceId: wsOpsId, userId: rinaId, role: 'viewer', joinedAt: now - 5 * dayMs }
    ])
    .onDuplicateKeyUpdate({ set: { role: sql`VALUES(role)` } });

  const boardRoadmapId = 'board-seed-roadmap';
  const boardOpsId = 'board-seed-ops';

  await db
    .insert(boards)
    .values([
      {
        id: boardRoadmapId,
        workspaceId: wsProductId,
        title: 'Roadmap Rilis Q4',
        shareToken: 'share-seed-roadmap',
        updatedAt: now - 1800_000
      },
      {
        id: boardOpsId,
        workspaceId: wsOpsId,
        title: 'Kalender Editorial',
        shareToken: null,
        updatedAt: now - 3600_000
      }
    ])
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });

  const colBacklog = 'col-seed-backlog';
  const colDoing = 'col-seed-doing';
  const colReview = 'col-seed-review';
  const colDone = 'col-seed-done';
  const colOpsTodo = 'col-seed-ops-todo';
  const colOpsDone = 'col-seed-ops-done';

  await db
    .insert(columns)
    .values([
      { id: colBacklog, boardId: boardRoadmapId, title: 'Backlog', color: '#64748B', order: 0, wipLimit: null, updatedAt: now },
      { id: colDoing, boardId: boardRoadmapId, title: 'Sedang Dikerjakan', color: '#3B82F6', order: 1, wipLimit: 3, updatedAt: now },
      { id: colReview, boardId: boardRoadmapId, title: 'Review', color: '#F59E0B', order: 2, wipLimit: 2, updatedAt: now },
      { id: colDone, boardId: boardRoadmapId, title: 'Selesai', color: '#10B981', order: 3, wipLimit: null, updatedAt: now },
      { id: colOpsTodo, boardId: boardOpsId, title: 'Draft Konten', color: '#6366F1', order: 0, wipLimit: null, updatedAt: now },
      { id: colOpsDone, boardId: boardOpsId, title: 'Terbit', color: '#10B981', order: 1, wipLimit: null, updatedAt: now }
    ])
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });

  await db
    .insert(cards)
    .values([
      {
        id: 'card-seed-1',
        boardId: boardRoadmapId,
        columnId: colBacklog,
        title: 'Integrasi Webhook Slack & Discord',
        description: 'Kirim notifikasi otomatis ketika kartu berpindah ke kolom Selesai.',
        priority: 'medium',
        startDate: isoDate(1),
        dueDate: isoDate(5),
        coverImage: null,
        tags: [{ id: 'tag-api', name: 'API', color: '#3B82F6' }],
        checklist: [
          { id: 'chk-1', text: 'Desain payload webhook', completed: true },
          { id: 'chk-2', text: 'Tambah retry backoff', completed: false }
        ],
        attachments: [],
        assignees: [bimaId],
        blockedBy: [],
        recurrence: null,
        autoMoveDone: true,
        order: 0,
        updatedAt: now
      },
      {
        id: 'card-seed-2',
        boardId: boardRoadmapId,
        columnId: colDoing,
        title: 'Optimasi Sinkronisasi Offline-First',
        description: 'Pastikan antrean sinkronisasi lokal otomatis tersambung saat online kembali.',
        priority: 'high',
        startDate: isoDate(-1),
        dueDate: isoDate(2),
        coverImage: null,
        tags: [{ id: 'tag-sync', name: 'Sync', color: '#10B981' }],
        checklist: [
          { id: 'chk-3', text: 'Isolasi key localStorage per user', completed: true },
          { id: 'chk-4', text: 'Uji konflik multi-tab', completed: false }
        ],
        attachments: [],
        assignees: [rinaId, sariId],
        blockedBy: [],
        recurrence: null,
        autoMoveDone: true,
        order: 0,
        updatedAt: now
      },
      {
        id: 'card-seed-3',
        boardId: boardRoadmapId,
        columnId: colReview,
        title: 'Audit Copywriting Landing Page & App Shell',
        description: 'Menghilangkan jargon kaku dan menonjolkan fitur Focus Timer serta Daily Habits.',
        priority: 'urgent',
        startDate: isoDate(-2),
        dueDate: isoDate(0),
        coverImage: null,
        tags: [{ id: 'tag-ux', name: 'UX', color: '#F59E0B' }],
        checklist: [{ id: 'chk-5', text: 'Review semua section hero', completed: true }],
        attachments: [],
        assignees: [sariId],
        blockedBy: [],
        recurrence: null,
        autoMoveDone: true,
        order: 0,
        updatedAt: now
      },
      {
        id: 'card-seed-4',
        boardId: boardRoadmapId,
        columnId: colDone,
        title: 'Setup Header Cache-Control Anti Stale Chunk',
        description: 'Mencegah browser menyimpan index.html lama setelah deploy Wasmer Edge.',
        priority: 'high',
        startDate: isoDate(-4),
        dueDate: isoDate(-1),
        coverImage: null,
        tags: [{ id: 'tag-infra', name: 'Infra', color: '#6366F1' }],
        checklist: [{ id: 'chk-6', text: 'Verifikasi build server & client', completed: true }],
        attachments: [],
        assignees: [rinaId],
        blockedBy: [],
        recurrence: null,
        autoMoveDone: true,
        order: 0,
        updatedAt: now
      },
      {
        id: 'card-seed-5',
        boardId: boardOpsId,
        columnId: colOpsTodo,
        title: 'Artikel Panduan Produktivitas Tanpa Pindah Tab',
        description: 'Membahas alur kerja Docs ke Kanban 1-klik di Yuumotion.',
        priority: 'medium',
        startDate: isoDate(0),
        dueDate: isoDate(3),
        coverImage: null,
        tags: [{ id: 'tag-docs', name: 'Konten', color: '#EC4899' }],
        checklist: [],
        attachments: [],
        assignees: [bimaId],
        blockedBy: [],
        recurrence: null,
        autoMoveDone: true,
        order: 0,
        updatedAt: now
      }
    ])
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });

  const pageGuideId = 'page-seed-guide';
  await db
    .insert(pages)
    .values([
      {
        id: pageGuideId,
        workspaceId: wsProductId,
        parentId: null,
        title: 'Panduan Kerja Tim Yuumotion',
        icon: '📘',
        coverImage: null,
        contentHtml:
          '<h1>Panduan Kerja Tim</h1><p>Gunakan dokumen ini untuk menyusun spesifikasi sebelum mengubah poin penting menjadi kartu Kanban.</p><ul><li>Tulis catatan rapat dengan rapi</li><li>Ubah tugas menjadi kartu dengan tombol Kirim ke Board</li><li>Gunakan Focus Timer saat eksekusi</li></ul>',
        shareToken: 'page-share-seed-guide',
        createdAt: now - 9 * dayMs,
        updatedAt: now - 3600_000
      },
      {
        id: 'page-seed-meeting',
        workspaceId: wsProductId,
        parentId: pageGuideId,
        title: 'Catatan Sinkronisasi Mingguan',
        icon: '🗒️',
        coverImage: null,
        contentHtml:
          '<h2>Agenda Mingguan</h2><p>Fokus minggu ini adalah stabilitas cache deploy dan konsistensi tampilan mobile.</p>',
        shareToken: null,
        createdAt: now - 3 * dayMs,
        updatedAt: now - 1800_000
      },
      {
        id: 'page-seed-editorial',
        workspaceId: wsOpsId,
        parentId: null,
        title: 'Standar Penulisan & Gaya Bahasa',
        icon: '✍️',
        coverImage: null,
        contentHtml:
          '<h1>Standar Bahasa</h1><p>Gunakan kalimat ringkas, jelas, dan langsung ke inti agar mudah dipahami siapa saja.</p>',
        shareToken: null,
        createdAt: now - 6 * dayMs,
        updatedAt: now - 7200_000
      }
    ])
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });

  await db
    .insert(activities)
    .values([
      {
        id: 'act-seed-1',
        workspaceId: wsProductId,
        boardId: boardRoadmapId,
        cardId: 'card-seed-4',
        userId: rinaId,
        userName: 'Rina Kusuma',
        action: 'card_moved',
        summary: 'Memindahkan kartu "Setup Header Cache-Control" ke Selesai',
        createdAt: now - 7200_000
      },
      {
        id: 'act-seed-2',
        workspaceId: wsProductId,
        boardId: boardRoadmapId,
        cardId: 'card-seed-3',
        userId: sariId,
        userName: 'Sari Dewi',
        action: 'card_updated',
        summary: 'Memperbarui checklist pada "Audit Copywriting Landing Page"',
        createdAt: now - 3600_000
      },
      {
        id: 'act-seed-3',
        workspaceId: wsOpsId,
        boardId: boardOpsId,
        cardId: 'card-seed-5',
        userId: bimaId,
        userName: 'Bima Pratama',
        action: 'card_created',
        summary: 'Membuat kartu baru "Artikel Panduan Produktivitas"',
        createdAt: now - 1800_000
      }
    ])
    .onDuplicateKeyUpdate({ set: { createdAt: sql`VALUES(created_at)` } });

  await db
    .insert(notifications)
    .values([
      {
        id: 'notif-seed-1',
        workspaceId: wsProductId,
        recipientUserId: bimaId,
        actorId: rinaId,
        actorName: 'Rina Kusuma',
        type: 'assignment',
        entityType: 'card',
        entityId: 'card-seed-1',
        boardId: boardRoadmapId,
        title: 'Tugas Baru Ditugaskan',
        snippet: 'Rina menugaskan Anda pada kartu Integrasi Webhook Slack & Discord.',
        isRead: false,
        createdAt: now - 5400_000
      },
      {
        id: 'notif-seed-2',
        workspaceId: wsProductId,
        recipientUserId: sariId,
        actorId: bimaId,
        actorName: 'Bima Pratama',
        type: 'mention',
        entityType: 'page',
        entityId: pageGuideId,
        boardId: null,
        title: 'Disebutkan di Dokumen',
        snippet: 'Bima menyebut Anda di Panduan Kerja Tim Yuumotion.',
        isRead: true,
        createdAt: now - 9000_000
      }
    ])
    .onDuplicateKeyUpdate({ set: { createdAt: sql`VALUES(created_at)` } });

  await db
    .insert(uploads)
    .values([
      {
        id: 'upl-seed-1',
        workspaceId: wsProductId,
        userId: rinaId,
        fileName: 'architecture-overview.png',
        mimeType: 'image/png',
        size: 184320,
        storageUrl: '/api/uploads/sample-architecture.png',
        createdAt: now - 5 * dayMs
      },
      {
        id: 'upl-seed-2',
        workspaceId: wsOpsId,
        userId: bimaId,
        fileName: 'editorial-brief-q4.pdf',
        mimeType: 'application/pdf',
        size: 412600,
        storageUrl: '/api/uploads/editorial-brief-q4.pdf',
        createdAt: now - 2 * dayMs
      }
    ])
    .onDuplicateKeyUpdate({ set: { createdAt: sql`VALUES(created_at)` } });

  return {
    seeded: true,
    counts: {
      users: 3,
      workspaces: 2,
      workspace_members: 5,
      boards: 2,
      columns: 6,
      cards: 5,
      pages: 3,
      activities: 3,
      notifications: 2,
      uploads: 2
    }
  };
}
