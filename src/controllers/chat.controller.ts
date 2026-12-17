import { Request, Response } from 'express';
import { ChatService, chatService } from '../services/chat.service';
import {
  assertValidUuid,
  parseBoundedPositiveInt,
  requireNonEmptyString,
} from '../utils/validation';

export const createChatController = (service: ChatService = chatService) => ({
  createOrGetChat: async (req: Request, res: Response): Promise<void> => {
    const userAId = requireNonEmptyString(req.body?.userAId, 'userAId');
    const userBId = requireNonEmptyString(req.body?.userBId, 'userBId');

    const result = await service.createOrGetChat(userAId, userBId);
    res.status(result.created ? 201 : 200).json(result);
  },

  sendMessage: async (req: Request, res: Response): Promise<void> => {
    const chatId = assertValidUuid(req.params.chatId, 'chatId');
    const senderId = requireNonEmptyString(req.body?.senderId, 'senderId');
    const text = requireNonEmptyString(req.body?.text, 'text');

    const message = await service.sendMessage(chatId, senderId, text);
    res.status(201).json({ message });
  },

  getMessages: async (req: Request, res: Response): Promise<void> => {
    const chatId = assertValidUuid(req.params.chatId, 'chatId');
    const limit = parseBoundedPositiveInt(req.query.limit, 50, 200, 'limit');

    const messages = await service.getMessages(chatId, limit);
    res.status(200).json({ chatId, messages });
  },

  markMessageRead: async (req: Request, res: Response): Promise<void> => {
    const chatId = assertValidUuid(req.params.chatId, 'chatId');
    const messageId = requireNonEmptyString(req.params.messageId, 'messageId');
    const userId = requireNonEmptyString(req.body?.userId, 'userId');

    const receipt = await service.markMessageRead(chatId, messageId, userId);
    res.status(200).json(receipt);
  },

  updateLastSeen: async (req: Request, res: Response): Promise<void> => {
    const chatId = assertValidUuid(req.params.chatId, 'chatId');
    const userId = requireNonEmptyString(req.body?.userId, 'userId');
    const messageId = requireNonEmptyString(req.body?.messageId, 'messageId');

    const lastSeen = await service.updateLastSeen(chatId, userId, messageId);
    res.status(200).json(lastSeen);
  },

  listUserChats: async (req: Request, res: Response): Promise<void> => {
    const userId = requireNonEmptyString(req.params.userId, 'userId');

    const result = await service.listUserChats(userId);
    res.status(200).json(result);
  },
});
