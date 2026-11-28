import React from 'react';
import {
  AuthUser,
  Board,
  Card,
  ChecklistItem,
  Column,
  Workspace
} from '../types/board';
import { INITIAL_BOARD } from '../lib/constants';
import { createSyncManager } from '../lib/sync';
import { BoardTemplate } from '../data/boardTemplates';
import { ActivityService } from '../services/activityService';
import { toast } from '../components/ui';

export interface UseBoardCardCrudParams {
  currentUser: AuthUser;
  canEdit: boolean;
  setWorkspaces: React.Dispatch<React.SetStateAction<Workspace[]>>;
  activeWorkspace: Workspace;
  activeWorkspaceId: string;
  activeBoard: Board;
  activeTarget: { type: 'workspace' | 'board' | 'page'; id: string };
  setActiveTarget: React.Dispatch<React.SetStateAction<{ type: 'workspace' | 'board' | 'page'; id: string }>>;
  syncManagerRef: React.MutableRefObject<ReturnType<typeof createSyncManager> | null>;
}

export function useBoardCardCrud({
  currentUser,
  canEdit,
  setWorkspaces,
  activeWorkspace,
  activeWorkspaceId,
  activeBoard,
  activeTarget,
  setActiveTarget,
  syncManagerRef
}: UseBoardCardCrudParams) {
  const handleAddBoard = (title: string, codePrefix?: string) => {
    if (!canEdit) return;

    const cleanPrefix = (codePrefix || title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'YUU')
      .toUpperCase()
      .slice(0, 6);

    const newBoard: Board = {
      id: `board-${Date.now()}`,
      workspaceId: activeWorkspaceId,
      title,
      codePrefix: cleanPrefix,
      columns: INITIAL_BOARD.columns.map((c) => ({ ...c, updatedAt: Date.now() })),
      cards: {},
      updatedAt: Date.now()
    };

    setWorkspaces((prev) =>
      prev.map((ws) =>
        ws.id === activeWorkspaceId ? { ...ws, boards: [...ws.boards, newBoard] } : ws
      )
    );
    setActiveTarget({ type: 'board', id: newBoard.id });
    toast.success(`Board "${title}" berhasil dibuat.`);
  };

  const handleRenameBoard = (boardId: string, newTitle: string) => {
    if (!canEdit) return;
    setWorkspaces((prev) =>
      prev.map((ws) =>
        ws.id === activeWorkspaceId
          ? {
              ...ws,
              boards: ws.boards.map((b) =>
                b.id === boardId ? { ...b, title: newTitle, updatedAt: Date.now() } : b
              )
            }
          : ws
      )
    );
    toast.success('Nama papan diperbarui.');
  };

  const handleDeleteBoard = (boardId: string) => {
    if (!canEdit) return;

    const remainingBoards = activeWorkspace.boards.filter((b) => b.id !== boardId);
    setWorkspaces((prev) =>
      prev.map((ws) =>
        ws.id === activeWorkspaceId ? { ...ws, boards: remainingBoards } : ws
      )
    );

    if (activeTarget.type === 'board' && activeTarget.id === boardId) {
      if (remainingBoards.length > 0) {
        setActiveTarget({ type: 'board', id: remainingBoards[0].id });
      } else if (activeWorkspace.pages.length > 0) {
        setActiveTarget({ type: 'page', id: activeWorkspace.pages[0].id });
      }
    }
    toast.success('Papan Kanban berhasil dihapus.');
  };

  const handleUpdateActiveBoard = (updater: (prevBoard: Board) => Board) => {
    if (!canEdit) return;

    setWorkspaces((prevWs) =>
      prevWs.map((ws) => {
        if (ws.id !== activeWorkspaceId) return ws;
        const nextBoards = ws.boards.map((b) => (b.id === activeBoard.id ? updater(b) : b));
        return { ...ws, boards: nextBoards };
      })
    );
  };

  const createCardWithOptionalDate = (columnId: string, title: string, dueDate?: string) => {
    if (!canEdit) return;

    const newCard: Card = {
      id: `card-${Date.now()}`,
      columnId,
      title,
      description: '',
      tags: [],
      priority: dueDate ? 'medium' : 'low',
      dueDate,
      checklist: [],
      attachments: [],
      order: Object.values(activeBoard.cards).filter((c) => c.columnId === columnId).length,
      updatedAt: Date.now()
    };

    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      cards: { ...prev.cards, [newCard.id]: newCard }
    }));

    syncManagerRef.current?.broadcast({
      type: 'CARD_UPSERT',
      card: newCard,
      senderId: currentUser.id
    });
    ActivityService.record({
      workspaceId: activeWorkspace.id,
      boardId: activeBoard.id,
      cardId: newCard.id,
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'card.created',
      summary: `menambahkan kartu "${title}"`
    });
    toast.success(`Kartu "${title}" berhasil ditambahkan.`);
  };

  const handleAddCard = (columnId: string, title: string) => {
    createCardWithOptionalDate(columnId, title);
  };

  const handleAddCardOnDate = (columnId: string, title: string, dueDate: string) => {
    createCardWithOptionalDate(columnId, title, dueDate);
  };

  const handleUpdateCard = (updated: Card) => {
    if (!canEdit) return;

    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      cards: { ...prev.cards, [updated.id]: updated }
    }));

    syncManagerRef.current?.broadcast({
      type: 'CARD_UPSERT',
      card: updated,
      senderId: currentUser.id
    });
  };

  const handleDeleteCard = (cardId: string) => {
    if (!canEdit) return;

    handleUpdateActiveBoard((prev) => {
      const next = { ...prev.cards };
      delete next[cardId];
      return { ...prev, updatedAt: Date.now(), cards: next };
    });

    syncManagerRef.current?.broadcast({
      type: 'CARD_DELETE',
      cardId,
      senderId: currentUser.id,
      updatedAt: Date.now()
    });
    toast.info('Kartu telah dihapus.');
  };

  const handleConvertChecklistToCard = (sourceCardId: string, item: ChecklistItem) => {
    if (!canEdit) return;
    const sourceCard = activeBoard.cards[sourceCardId];
    if (!sourceCard) return;

    const newCardId = `card-${Date.now()}`;
    const newCard: Card = {
      id: newCardId,
      columnId: sourceCard.columnId,
      title: item.text,
      description: '',
      tags: [],
      priority: 'medium',
      dueDate: item.dueDate,
      assignees: item.assigneeId ? [item.assigneeId] : undefined,
      checklist: [],
      attachments: [],
      order: Object.values(activeBoard.cards).filter((c) => c.columnId === sourceCard.columnId).length,
      updatedAt: Date.now()
    };

    const updatedSource: Card = {
      ...sourceCard,
      checklist: sourceCard.checklist.filter((c) => c.id !== item.id),
      updatedAt: Date.now()
    };

    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      cards: {
        ...prev.cards,
        [sourceCardId]: updatedSource,
        [newCardId]: newCard
      }
    }));

    syncManagerRef.current?.broadcast({ type: 'CARD_UPSERT', card: updatedSource, senderId: currentUser.id });
    syncManagerRef.current?.broadcast({ type: 'CARD_UPSERT', card: newCard, senderId: currentUser.id });
    toast.success(`Sub-tugas "${item.text}" dijadikan kartu baru.`);
  };

  const handleDropCard = (cardId: string, targetColumnId: string, targetIndex?: number) => {
    if (!canEdit) return;

    const card = activeBoard.cards[cardId];
    if (!card) return;

    const isSameColumn = card.columnId === targetColumnId;
    if (isSameColumn && targetIndex === undefined) return;

    const targetCards = Object.values(activeBoard.cards)
      .filter((c) => c.columnId === targetColumnId && c.id !== cardId)
      .sort((a, b) => a.order - b.order);

    const insertAt =
      targetIndex !== undefined
        ? Math.max(0, Math.min(targetIndex, targetCards.length))
        : targetCards.length;

    if (isSameColumn) {
      const currentCards = Object.values(activeBoard.cards)
        .filter((c) => c.columnId === targetColumnId)
        .sort((a, b) => a.order - b.order);
      const oldIdx = currentCards.findIndex((c) => c.id === cardId);
      const adjustedIdx = oldIdx !== -1 && insertAt > oldIdx ? insertAt - 1 : insertAt;
      if (oldIdx === adjustedIdx) return;

      const reordered = [...targetCards];
      reordered.splice(adjustedIdx, 0, { ...card, updatedAt: Date.now() });

      const nextCards = { ...activeBoard.cards };
      reordered.forEach((c, idx) => {
        nextCards[c.id] = { ...c, order: idx };
      });

      handleUpdateActiveBoard((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        cards: nextCards
      }));

      syncManagerRef.current?.broadcast({
        type: 'CARD_MOVE',
        cardId,
        targetColumnId,
        targetOrder: adjustedIdx,
        senderId: currentUser.id,
        updatedAt: Date.now()
      });
      return;
    }

    const updatedCard: Card = {
      ...card,
      columnId: targetColumnId,
      order: insertAt,
      updatedAt: Date.now()
    };

    const nextCards = { ...activeBoard.cards };
    const originRemaining = Object.values(activeBoard.cards)
      .filter((c) => c.columnId === card.columnId && c.id !== cardId)
      .sort((a, b) => a.order - b.order);
    originRemaining.forEach((c, idx) => {
      nextCards[c.id] = { ...c, order: idx };
    });

    const nextTargetList = [...targetCards];
    nextTargetList.splice(insertAt, 0, updatedCard);
    nextTargetList.forEach((c, idx) => {
      nextCards[c.id] = { ...c, order: idx };
    });

    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      cards: nextCards
    }));

    const targetCol = activeBoard.columns.find((c) => c.id === targetColumnId);
    const targetOrder = insertAt;
    const isDoneCol = Boolean(
      targetCol &&
        (targetCol.title.toLowerCase().includes('done') ||
          targetCol.title.toLowerCase().includes('selesai') ||
          targetCol.title.toLowerCase().includes('completed'))
    );

    if (isDoneCol && card.recurrence && activeBoard.columns[0]) {
      const firstColId = activeBoard.columns[0].id;
      const baseDate = card.dueDate ? new Date(card.dueDate) : new Date();
      const nextDate = new Date(baseDate);
      if (card.recurrence.frequency === 'daily') {
        nextDate.setDate(baseDate.getDate() + card.recurrence.interval);
      } else if (card.recurrence.frequency === 'weekly') {
        nextDate.setDate(baseDate.getDate() + card.recurrence.interval * 7);
      } else {
        nextDate.setMonth(baseDate.getMonth() + card.recurrence.interval);
      }
      const nextDueStr = nextDate.toISOString().slice(0, 10);
      const recurringCard: Card = {
        ...card,
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        columnId: firstColId,
        dueDate: nextDueStr,
        checklist: card.checklist.map((item) => ({ ...item, completed: false })),
        order: Object.values(activeBoard.cards).filter((c) => c.columnId === firstColId).length,
        updatedAt: Date.now()
      };
      handleUpdateActiveBoard((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        cards: { ...prev.cards, [recurringCard.id]: recurringCard }
      }));
      toast.success(`Tugas berulang dibuat untuk ${nextDueStr}.`);
    }

    ActivityService.record({
      workspaceId: activeWorkspace.id,
      boardId: activeBoard.id,
      cardId,
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'card.moved',
      summary: `memindahkan kartu "${card.title}" ke ${targetCol?.title || 'kolom baru'}`
    });

    syncManagerRef.current?.broadcast({
      type: 'CARD_MOVE',
      cardId,
      targetColumnId,
      targetOrder,
      senderId: currentUser.id,
      updatedAt: updatedCard.updatedAt
    });
    toast.info('Kartu dipindahkan.');
  };

  const handleCreateBoardFromTemplate = (template: BoardTemplate) => {
    if (!canEdit) return;
    const boardId = `board-${Date.now()}`;
    const columns: Column[] = template.columns.map((col, idx) => ({
      id: `col-${Date.now()}-${idx}`,
      title: col.title,
      color: col.color,
      order: idx,
      wipLimit: col.wipLimit,
      updatedAt: Date.now()
    }));

    const cards: Record<string, Card> = {};
    template.sampleCards.forEach((sc, idx) => {
      const targetCol = columns[sc.columnIndex] || columns[0];
      if (!targetCol) return;
      const cid = `card-${Date.now()}-${idx}`;
      cards[cid] = {
        id: cid,
        columnId: targetCol.id,
        title: sc.title,
        description: sc.description,
        tags: [],
        priority: sc.priority,
        checklist: [],
        attachments: [],
        order: idx,
        updatedAt: Date.now()
      };
    });

    const newBoard: Board = {
      id: boardId,
      workspaceId: activeWorkspace.id,
      title: template.name,
      columns,
      cards,
      updatedAt: Date.now()
    };

    setWorkspaces((prev) =>
      prev.map((ws) =>
        ws.id === activeWorkspace.id ? { ...ws, boards: [...ws.boards, newBoard] } : ws
      )
    );
    setActiveTarget({ type: 'board', id: boardId });
    ActivityService.record({
      workspaceId: activeWorkspace.id,
      boardId,
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'board.created',
      summary: `membuat papan "${template.name}" dari template`
    });
    toast.success(`Papan "${template.name}" berhasil dibuat.`);
  };

  const handleAddColumn = (title: string, color: string) => {
    if (!canEdit) return;

    const newCol: Column = {
      id: `col-${Date.now()}`,
      title,
      color,
      order: activeBoard.columns.length,
      updatedAt: Date.now()
    };

    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      columns: [...prev.columns, newCol]
    }));

    syncManagerRef.current?.broadcast({
      type: 'COLUMN_UPSERT',
      column: newCol,
      senderId: currentUser.id
    });
  };

  const handleDeleteColumn = (columnId: string) => {
    if (!canEdit) return;

    handleUpdateActiveBoard((prev) => {
      const nextCols = prev.columns.filter((c) => c.id !== columnId);
      const nextCards: Record<string, Card> = {};
      Object.values(prev.cards).forEach((c) => {
        if (c.columnId !== columnId) nextCards[c.id] = c;
      });
      return { ...prev, updatedAt: Date.now(), columns: nextCols, cards: nextCards };
    });

    syncManagerRef.current?.broadcast({
      type: 'COLUMN_DELETE',
      columnId,
      senderId: currentUser.id,
      updatedAt: Date.now()
    });
  };

  const handleReorderColumns = (columnId: string, targetIndex: number) => {
    if (!canEdit) return;
    handleUpdateActiveBoard((prev) => {
      const sorted = [...prev.columns].sort((a, b) => a.order - b.order);
      const col = sorted.find((c) => c.id === columnId);
      if (!col) return prev;
      const without = sorted.filter((c) => c.id !== columnId);
      without.splice(targetIndex, 0, col);
      return {
        ...prev,
        updatedAt: Date.now(),
        columns: without.map((c, idx) => ({ ...c, order: idx, updatedAt: Date.now() }))
      };
    });
  };

  const handleUpdateWipLimit = (columnId: string, wipLimit?: number) => {
    if (!canEdit) return;
    handleUpdateActiveBoard((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      columns: prev.columns.map((c) =>
        c.id === columnId ? { ...c, wipLimit, updatedAt: Date.now() } : c
      )
    }));
  };

  const handleRenameCard = (cardId: string, newTitle: string) => {
    if (!canEdit) return;
    const card = activeBoard.cards[cardId];
    if (!card) return;
    handleUpdateCard({ ...card, title: newTitle, updatedAt: Date.now() });
  };

  return {
    handleAddBoard,
    handleRenameBoard,
    handleDeleteBoard,
    handleUpdateActiveBoard,
    handleAddCard,
    handleAddCardOnDate,
    handleUpdateCard,
    handleDeleteCard,
    handleConvertChecklistToCard,
    handleDropCard,
    handleCreateBoardFromTemplate,
    handleAddColumn,
    handleDeleteColumn,
    handleReorderColumns,
    handleUpdateWipLimit,
    handleRenameCard
  };
}
