export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  createdAt: string | null;
  readBy: Record<string, string | null>;
}

export interface ReadReceiptResult {
  chatId: string;
  messageId: string;
  userId: string;
  readAt: string | null;
}

export interface LastSeenResult {
  chatId: string;
  userId: string;
  messageId: string;
  updatedAt: string | null;
}
