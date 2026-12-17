import { Router } from 'express';
import { createChatController } from '../controllers/chat.controller';
import { ChatService, chatService } from '../services/chat.service';

export const createChatRouter = (service: ChatService = chatService): Router => {
  const router = Router();
  const controller = createChatController(service);

  router.post('/create', controller.createOrGetChat);
  router.post('/:chatId/message/send', controller.sendMessage);
  router.get('/:chatId/messages', controller.getMessages);
  router.post('/:chatId/message/:messageId/read', controller.markMessageRead);
  router.post('/:chatId/lastseen', controller.updateLastSeen);

  return router;
};
