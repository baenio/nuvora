import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { getShareDb, getUserDb } from "@/lib/db";

export async function listNotebooks(user: SessionUser) {
  const db = getUserDb(user);
  return db.notebook.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      sources: { select: { id: true, status: true } },
      _count: { select: { sources: true } },
    },
  });
}

export async function getNotebookDetail(user: SessionUser, notebookId: string) {
  const db = getUserDb(user);

  return db.notebook.findFirst({
    where: { id: notebookId },
    include: {
      sources: {
        orderBy: { createdAt: "asc" },
        include: {
          chunks: {
            orderBy: { index: "asc" },
            select: {
              id: true,
              index: true,
              content: true,
              startOffset: true,
              endOffset: true,
              page: true,
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        take: 80,
        include: {
          citations: {
            include: {
              source: { select: { title: true } },
              chunk: { select: { page: true } },
            },
            orderBy: { marker: "asc" },
          },
        },
      },
      notes: { orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] },
      outputs: { orderBy: { updatedAt: "desc" } },
      audio: { orderBy: { createdAt: "desc" } },
      mindMap: true,
      discoveries: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function getSharedNotebook(shareToken: string) {
  const db = getShareDb(shareToken);

  return db.notebook.findFirst({
    where: { shareToken },
    include: {
      sources: {
        orderBy: { createdAt: "asc" },
        include: {
          chunks: {
            orderBy: { index: "asc" },
            select: {
              id: true,
              index: true,
              content: true,
              startOffset: true,
              endOffset: true,
              page: true,
            },
          },
        },
      },
      outputs: {
        where: { kind: { in: ["SUMMARY", "TOC", "BRIEFING"] } },
        orderBy: { updatedAt: "desc" },
      },
    },
  });
}

export type NotebookListItem = Awaited<ReturnType<typeof listNotebooks>>[number];
export type NotebookDetail = NonNullable<Awaited<ReturnType<typeof getNotebookDetail>>>;
export type SharedNotebook = NonNullable<Awaited<ReturnType<typeof getSharedNotebook>>>;
