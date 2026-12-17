import { Router } from 'express';
import { createChatController } from '../controllers/chat.controller';
import { ChatService, chatService } from '../services/chat.service';

export const createUserRouter = (service: ChatService = chatService): Router => {
  const router = Router();
  const controller = createChatController(service);

  router.get('/:userId/chats', controller.listUserChats);

  return router;
};
