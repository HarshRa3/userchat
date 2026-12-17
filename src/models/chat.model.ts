export type ChatType = 'direct' | 'group';

export interface ChatRecord {
  id: string;
  type: ChatType | string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMemberRecord {
  chatId: string;
  userId: string;
  joinedAt: Date;
}

export interface CreateDirectChatResult {
  chatId: string;
  created: boolean;
  memberIds: string[];
}

export interface ChatMembershipStatus {
  chatExists: boolean;
  isMember: boolean;
}

export interface UserChatSummary {
  chatId: string;
  type: ChatType | string;
  memberIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface UserChatListItem {
  chatId: string;
  type: ChatType | string;
  memberIds: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UserChatsResponse {
  userId: string;
  chats: UserChatListItem[];
}
