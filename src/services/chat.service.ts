import { FieldPath, FieldValue, Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS, requireFirestore } from '../config/firebase';
import {
  ChatMessage,
  LastSeenResult,
  ReadReceiptResult,
  UserChatsResponse,
} from '../models';
import * as chatRepository from '../repositories/chat.repository';
import { HttpError } from '../utils/error';

export interface ChatRepositoryPort {
  createOrGetDirectChat: typeof chatRepository.createOrGetDirectChat;
  findChatById: typeof chatRepository.findChatById;
  getChatMembershipStatus: typeof chatRepository.getChatMembershipStatus;
  touchChatUpdatedAt: typeof chatRepository.touchChatUpdatedAt;
  listChatsByUserId: typeof chatRepository.listChatsByUserId;
}

export interface ChatServiceDeps {
  repo: ChatRepositoryPort;
  getFirestore: () => Firestore;
}

interface FirestoreTimestampLike {
  toDate: () => Date;
}

const isTimestampLike = (value: unknown): value is FirestoreTimestampLike =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as FirestoreTimestampLike).toDate === 'function';

const toIsoString = (value: unknown): string | null => {
  if (!value) {
    return null;
  }
  if (isTimestampLike(value)) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return null;
};

const formatReadBy = (raw: unknown): Record<string, string | null> => {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const formatted: Record<string, string | null> = {};
  for (const [userId, timestamp] of Object.entries(raw as Record<string, unknown>)) {
    formatted[userId] = toIsoString(timestamp);
  }
  return formatted;
};

export class ChatService {
  private readonly deps: ChatServiceDeps;

  constructor(deps?: ChatServiceDeps) {
    this.deps = deps ?? {
      repo: chatRepository,
      getFirestore: requireFirestore,
    };
  }

  private async assertChatExists(chatId: string): Promise<void> {
    const chat = await this.deps.repo.findChatById(chatId);
    if (!chat) {
      throw new HttpError(404, `Chat ${chatId} not found`);
    }
  }

  private async assertChatMembership(chatId: string, userId: string): Promise<void> {
    const status = await this.deps.repo.getChatMembershipStatus(chatId, userId);
    if (!status.chatExists) {
      throw new HttpError(404, `Chat ${chatId} not found`);
    }
    if (!status.isMember) {
      throw new HttpError(403, `User ${userId} is not a member of chat ${chatId}`);
    }
  }

  private getMessagesCollection(firestore: Firestore, chatId: string) {
    return firestore
      .collection(COLLECTIONS.CHATS)
      .doc(chatId)
      .collection(COLLECTIONS.MESSAGES);
  }

  async createOrGetChat(userAId: string, userBId: string) {
    if (userAId === userBId) {
      throw new HttpError(400, 'userAId and userBId must be different users');
    }
    return this.deps.repo.createOrGetDirectChat(userAId, userBId);
  }

  async sendMessage(chatId: string, senderId: string, text: string): Promise<ChatMessage> {
    await this.assertChatMembership(chatId, senderId);
    const firestore = this.deps.getFirestore();

    const messageRef = this.getMessagesCollection(firestore, chatId).doc();
    await messageRef.set({
      chatId,
      senderId,
      text,
      createdAt: FieldValue.serverTimestamp(),
      readBy: {},
    });

    const savedSnap = await messageRef.get();
    const data = savedSnap.data();

    await this.deps.repo.touchChatUpdatedAt(chatId);

    return {
      id: messageRef.id,
      chatId,
      senderId: (data?.senderId as string) ?? senderId,
      text: (data?.text as string) ?? text,
      createdAt: toIsoString(data?.createdAt),
      readBy: formatReadBy(data?.readBy),
    };
  }

  async getMessages(chatId: string, limit: number): Promise<ChatMessage[]> {
    await this.assertChatExists(chatId);
    const firestore = this.deps.getFirestore();

    const snapshot = await this.getMessagesCollection(firestore, chatId)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    const orderedDocs = [...snapshot.docs].reverse();
    return orderedDocs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        chatId: (data.chatId as string) ?? chatId,
        senderId: (data.senderId as string) ?? '',
        text: (data.text as string) ?? '',
        createdAt: toIsoString(data.createdAt),
        readBy: formatReadBy(data.readBy),
      };
    });
  }

  async markMessageRead(
    chatId: string,
    messageId: string,
    userId: string
  ): Promise<ReadReceiptResult> {
    await this.assertChatMembership(chatId, userId);
    const firestore = this.deps.getFirestore();

    const messageRef = this.getMessagesCollection(firestore, chatId).doc(messageId);
    const messageSnap = await messageRef.get();
    if (!messageSnap.exists) {
      throw new HttpError(404, `Message ${messageId} not found in chat ${chatId}`);
    }

    const receiptRef = firestore
      .collection(COLLECTIONS.CHATS)
      .doc(chatId)
      .collection(COLLECTIONS.READ_RECEIPTS)
      .doc(`${messageId}_${userId}`);

    const batch = firestore.batch();
    batch.update(messageRef, new FieldPath('readBy', userId), FieldValue.serverTimestamp());
    batch.set(
      receiptRef,
      {
        chatId,
        messageId,
        userId,
        readAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();

    const receiptSnap = await receiptRef.get();
    return {
      chatId,
      messageId,
      userId,
      readAt: toIsoString(receiptSnap.data()?.readAt),
    };
  }

  async updateLastSeen(
    chatId: string,
    userId: string,
    messageId: string
  ): Promise<LastSeenResult> {
    await this.assertChatMembership(chatId, userId);
    const firestore = this.deps.getFirestore();

    const messageRef = this.getMessagesCollection(firestore, chatId).doc(messageId);
    const messageSnap = await messageRef.get();
    if (!messageSnap.exists) {
      throw new HttpError(404, `Message ${messageId} not found in chat ${chatId}`);
    }

    const lastSeenRef = firestore
      .collection(COLLECTIONS.CHATS)
      .doc(chatId)
      .collection(COLLECTIONS.LAST_SEEN)
      .doc(userId);

    await lastSeenRef.set(
      {
        chatId,
        userId,
        messageId,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    const lastSeenSnap = await lastSeenRef.get();
    return {
      chatId,
      userId,
      messageId,
      updatedAt: toIsoString(lastSeenSnap.data()?.updatedAt),
    };
  }

  async listUserChats(userId: string): Promise<UserChatsResponse> {
    const chats = await this.deps.repo.listChatsByUserId(userId);
    return {
      userId,
      chats: chats.map((chat) => ({
        chatId: chat.chatId,
        type: chat.type,
        memberIds: chat.memberIds,
        createdAt: toIsoString(chat.createdAt),
        updatedAt: toIsoString(chat.updatedAt),
      })),
    };
  }
}

export const chatService = new ChatService();
