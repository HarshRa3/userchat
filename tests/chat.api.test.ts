import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import crypto from 'node:crypto';
import { FieldPath, Firestore } from 'firebase-admin/firestore';

import { createApp } from '../src/app';
import {
  ChatMembershipStatus,
  ChatRecord,
  CreateDirectChatResult,
  UserChatSummary,
} from '../src/models';
import { ChatRepositoryPort, ChatService } from '../src/services/chat.service';

// In-memory mock PostgreSQL repository
function createMockRepo(): ChatRepositoryPort {
  const chats = new Map<
    string,
    { id: string; type: string; directKey: string; members: string[]; createdAt: Date; updatedAt: Date }
  >();
  const directIndex = new Map<string, string>();

  return {
    async createOrGetDirectChat(userAId: string, userBId: string): Promise<CreateDirectChatResult> {
      const sorted = [userAId, userBId].sort();
      const key = JSON.stringify(sorted);
      const existingId = directIndex.get(key);
      if (existingId) {
        return { chatId: existingId, created: false, memberIds: sorted };
      }
      const id = crypto.randomUUID();
      const now = new Date();
      chats.set(id, { id, type: 'direct', directKey: key, members: sorted, createdAt: now, updatedAt: now });
      directIndex.set(key, id);
      return { chatId: id, created: true, memberIds: sorted };
    },

    async findChatById(chatId: string): Promise<ChatRecord | null> {
      const c = chats.get(chatId);
      return c ? { id: c.id, type: c.type, createdAt: c.createdAt, updatedAt: c.updatedAt } : null;
    },

    async getChatMembershipStatus(chatId: string, userId: string): Promise<ChatMembershipStatus> {
      const c = chats.get(chatId);
      return {
        chatExists: Boolean(c),
        isMember: Boolean(c && c.members.includes(userId)),
      };
    },

    async touchChatUpdatedAt(chatId: string): Promise<void> {
      const c = chats.get(chatId);
      if (c) {
        c.updatedAt = new Date();
      }
    },

    async listChatsByUserId(userId: string): Promise<UserChatSummary[]> {
      return [...chats.values()]
        .filter((c) => c.members.includes(userId))
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((c) => ({
          chatId: c.id,
          type: c.type,
          memberIds: [...c.members],
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        }));
    },
  };
}

// Minimal in-memory Firestore mock covering collection/doc/set/get/update/orderBy/limit/batch
function createMockFirestore(): { firestore: Firestore; store: Map<string, Record<string, unknown>> } {
  const store = new Map<string, Record<string, unknown>>();
  let seq = 0;

  const resolveSentinels = (value: unknown): unknown => {
    if (value && typeof value === 'object' && value.constructor?.name === 'ServerTimestampTransform') {
      seq += 1;
      return new Date(Date.UTC(2026, 0, 1, 0, 0, seq));
    }
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      const copy: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        copy[k] = resolveSentinels(v);
      }
      return copy;
    }
    return value;
  };

  const deepMerge = (
    target: Record<string, unknown>,
    source: Record<string, unknown>
  ): Record<string, unknown> => {
    const out = { ...target };
    for (const [k, v] of Object.entries(source)) {
      if (
        v &&
        typeof v === 'object' &&
        !(v instanceof Date) &&
        out[k] &&
        typeof out[k] === 'object' &&
        !(out[k] instanceof Date)
      ) {
        out[k] = deepMerge(out[k] as Record<string, unknown>, v as Record<string, unknown>);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const makeDocRef = (docPath: string) => ({
    id: docPath.split('/').pop() as string,
    path: docPath,
    collection: (sub: string) => makeCollectionRef(`${docPath}/${sub}`),
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
      const resolved = resolveSentinels(data) as Record<string, unknown>;
      const prev = store.get(docPath) ?? {};
      store.set(docPath, opts?.merge ? deepMerge(prev, resolved) : resolved);
    },
    get: async () => {
      const data = store.get(docPath);
      return {
        id: docPath.split('/').pop() as string,
        exists: data !== undefined,
        data: () => data,
      };
    },
    update: async (fieldOrPath: string | FieldPath, value: unknown) => {
      const existing = store.get(docPath);
      if (!existing) {
        throw new Error(`Document ${docPath} does not exist`);
      }
      const segments =
        fieldOrPath instanceof FieldPath
          ? ((fieldOrPath as unknown as { _internalPath?: { segments?: string[] } })._internalPath
              ?.segments ?? String(fieldOrPath).split('.'))
          : fieldOrPath.split('.');
      const next = { ...existing };
      let cursor: Record<string, unknown> = next;
      for (let i = 0; i < segments.length - 1; i += 1) {
        const seg = segments[i];
        cursor[seg] = { ...((cursor[seg] as Record<string, unknown>) ?? {}) };
        cursor = cursor[seg] as Record<string, unknown>;
      }
      cursor[segments[segments.length - 1]] = resolveSentinels(value);
      store.set(docPath, next);
    },
  });

  const makeCollectionRef = (colPath: string) => {
    const query = (orderDir?: 'asc' | 'desc', orderField?: string, max?: number) => ({
      orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') => query(dir, field, max),
      limit: (n: number) => query(orderDir, orderField, n),
      get: async () => {
        const prefix = `${colPath}/`;
        let docs = [...store.entries()]
          .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
          .map(([p, data]) => ({
            id: p.slice(prefix.length),
            exists: true,
            data: () => data,
          }));

        if (orderField) {
          docs.sort((a, b) => {
            const av = a.data()[orderField] as Date;
            const bv = b.data()[orderField] as Date;
            const diff = av.getTime() - bv.getTime();
            return orderDir === 'desc' ? -diff : diff;
          });
        }
        if (max !== undefined) {
          docs = docs.slice(0, max);
        }
        return { docs };
      },
    });

    return {
      doc: (id?: string) => makeDocRef(`${colPath}/${id ?? `msg_${++seq}`}`),
      ...query(),
    };
  };

  const firestore = {
    collection: (name: string) => makeCollectionRef(name),
    batch: () => {
      const ops: Array<() => Promise<void>> = [];
      return {
        update: (ref: ReturnType<typeof makeDocRef>, field: string | FieldPath, value: unknown) => {
          ops.push(() => ref.update(field, value));
        },
        set: (
          ref: ReturnType<typeof makeDocRef>,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => {
          ops.push(() => ref.set(data, opts));
        },
        commit: async () => {
          for (const op of ops) {
            await op();
          }
        },
      };
    },
  } as unknown as Firestore;

  return { firestore, store };
}

describe('Chat Backend APIs', () => {
  let server: Server;
  let baseUrl: string;
  let store: Map<string, Record<string, unknown>>;

  before(async () => {
    const repo = createMockRepo();
    const mock = createMockFirestore();
    store = mock.store;
    const service = new ChatService({
      repo,
      getFirestore: () => mock.firestore,
    });
    const app = createApp(service);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('creates or gets a 1:1 chat, sends ordered messages, updates read receipts and last seen, and lists user chats', async () => {
    // 1. Create or Get Chat
    const createRes = await fetch(`${baseUrl}/chat/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAId: 'alice', userBId: 'bob' }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as { chatId: string; created: boolean };
    assert.ok(createdBody.chatId);
    assert.equal(createdBody.created, true);

    // Reverse user order returns same chatId
    const getExistingRes = await fetch(`${baseUrl}/chat/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAId: 'bob', userBId: 'alice' }),
    });
    assert.equal(getExistingRes.status, 200);
    const existingBody = (await getExistingRes.json()) as { chatId: string; created: boolean };
    assert.equal(existingBody.chatId, createdBody.chatId);
    assert.equal(existingBody.created, false);

    // Reject same user
    const selfChatRes = await fetch(`${baseUrl}/chat/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAId: 'alice', userBId: 'alice' }),
    });
    assert.equal(selfChatRes.status, 400);

    const chatId = createdBody.chatId;

    // 2. Send Messages
    const msg1Res = await fetch(`${baseUrl}/chat/${chatId}/message/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: 'alice', text: 'Hello Bob' }),
    });
    assert.equal(msg1Res.status, 201);
    const msg1 = ((await msg1Res.json()) as { message: { id: string } }).message;

    const msg2Res = await fetch(`${baseUrl}/chat/${chatId}/message/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: 'bob', text: 'Hi Alice' }),
    });
    assert.equal(msg2Res.status, 201);
    const msg2 = ((await msg2Res.json()) as { message: { id: string } }).message;

    const msg3Res = await fetch(`${baseUrl}/chat/${chatId}/message/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: 'alice', text: 'How are you?' }),
    });
    assert.equal(msg3Res.status, 201);
    const msg3 = ((await msg3Res.json()) as { message: { id: string } }).message;

    // Non-member cannot send
    const nonMemberRes = await fetch(`${baseUrl}/chat/${chatId}/message/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: 'eve', text: 'Sneaky' }),
    });
    assert.equal(nonMemberRes.status, 403);

    // 4. Mark Message Read
    const readRes = await fetch(`${baseUrl}/chat/${chatId}/message/${msg1.id}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'bob' }),
    });
    assert.equal(readRes.status, 200);
    const readBody = (await readRes.json()) as { userId: string; messageId: string; readAt: string };
    assert.equal(readBody.userId, 'bob');
    assert.equal(readBody.messageId, msg1.id);
    assert.ok(readBody.readAt);
    assert.ok(store.has(`chats/${chatId}/readReceipts/${msg1.id}_bob`));

    // 3. Get Messages ordered by timestamp with limit
    const allMsgsRes = await fetch(`${baseUrl}/chat/${chatId}/messages?limit=50`);
    assert.equal(allMsgsRes.status, 200);
    const allMsgsBody = (await allMsgsRes.json()) as {
      messages: Array<{ id: string; text: string; readBy: Record<string, string> }>;
    };
    assert.deepEqual(
      allMsgsBody.messages.map((m) => m.id),
      [msg1.id, msg2.id, msg3.id]
    );
    assert.ok(allMsgsBody.messages[0].readBy.bob);

    const limitedMsgsRes = await fetch(`${baseUrl}/chat/${chatId}/messages?limit=2`);
    assert.equal(limitedMsgsRes.status, 200);
    const limitedMsgsBody = (await limitedMsgsRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      limitedMsgsBody.messages.map((m) => m.id),
      [msg2.id, msg3.id]
    );

    // 5. Update Last Seen Message
    const lastSeenRes = await fetch(`${baseUrl}/chat/${chatId}/lastseen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'bob', messageId: msg3.id }),
    });
    assert.equal(lastSeenRes.status, 200);
    const lastSeenBody = (await lastSeenRes.json()) as {
      userId: string;
      messageId: string;
      updatedAt: string;
    };
    assert.equal(lastSeenBody.userId, 'bob');
    assert.equal(lastSeenBody.messageId, msg3.id);
    assert.ok(lastSeenBody.updatedAt);
    assert.equal(store.get(`chats/${chatId}/lastSeen/bob`)?.messageId, msg3.id);

    // 6. List User Chats
    const userChatsRes = await fetch(`${baseUrl}/user/alice/chats`);
    assert.equal(userChatsRes.status, 200);
    const userChatsBody = (await userChatsRes.json()) as {
      userId: string;
      chats: Array<{ chatId: string; memberIds: string[] }>;
    };
    assert.equal(userChatsBody.userId, 'alice');
    assert.equal(userChatsBody.chats.length, 1);
    assert.equal(userChatsBody.chats[0].chatId, chatId);
    assert.deepEqual(userChatsBody.chats[0].memberIds, ['alice', 'bob']);
  });
});
