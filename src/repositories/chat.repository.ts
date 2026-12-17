import { pool, query } from '../config/db';
import {
  ChatMembershipStatus,
  ChatRecord,
  CreateDirectChatResult,
  UserChatSummary,
} from '../models';

/**
 * Create a new 1:1 chat between two users or return the existing one.
 */
export const createOrGetDirectChat = async (
  userAId: string,
  userBId: string
): Promise<CreateDirectChatResult> => {
  const sortedMembers = [userAId, userBId].sort();
  const directKey = JSON.stringify(sortedMembers);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      'INSERT INTO users (id) VALUES ($1), ($2) ON CONFLICT (id) DO NOTHING',
      sortedMembers
    );

    const insertResult = await client.query<{ id: string }>(
      `INSERT INTO chats (type, direct_key)
       VALUES ('direct', $1)
       ON CONFLICT (direct_key) DO NOTHING
       RETURNING id`,
      [directKey]
    );

    let chatId: string;
    let created = false;

    if (insertResult.rows.length > 0) {
      chatId = insertResult.rows[0].id;
      created = true;
    } else {
      const existingResult = await client.query<{ id: string }>(
        'SELECT id FROM chats WHERE direct_key = $1',
        [directKey]
      );
      chatId = existingResult.rows[0].id;
    }

    await client.query(
      `INSERT INTO chat_members (chat_id, user_id)
       VALUES ($1, $2), ($1, $3)
       ON CONFLICT (chat_id, user_id) DO NOTHING`,
      [chatId, sortedMembers[0], sortedMembers[1]]
    );

    await client.query('COMMIT');
    return { chatId, created, memberIds: sortedMembers };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Look up a chat by its UUID.
 */
export const findChatById = async (chatId: string): Promise<ChatRecord | null> => {
  const result = await query<ChatRecord>(
    `SELECT id, type, created_at AS "createdAt", updated_at AS "updatedAt"
     FROM chats
     WHERE id = $1`,
    [chatId]
  );
  return result.rows[0] ?? null;
};

/**
 * Check whether a chat exists and whether a user belongs to it.
 */
export const getChatMembershipStatus = async (
  chatId: string,
  userId: string
): Promise<ChatMembershipStatus> => {
  const result = await query<ChatMembershipStatus>(
    `SELECT
       EXISTS(SELECT 1 FROM chats WHERE id = $1) AS "chatExists",
       EXISTS(SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2) AS "isMember"`,
    [chatId, userId]
  );
  return result.rows[0];
};

/**
 * Update a chat's updated_at timestamp when new activity occurs.
 */
export const touchChatUpdatedAt = async (chatId: string): Promise<void> => {
  await query('UPDATE chats SET updated_at = NOW() WHERE id = $1', [chatId]);
};

/**
 * List all chats for a user along with all member IDs from PostgreSQL.
 */
export const listChatsByUserId = async (userId: string): Promise<UserChatSummary[]> => {
  const result = await query<UserChatSummary>(
    `SELECT
       c.id AS "chatId",
       c.type,
       ARRAY_AGG(cm_all.user_id ORDER BY cm_all.user_id) AS "memberIds",
       c.created_at AS "createdAt",
       c.updated_at AS "updatedAt"
     FROM chats c
     INNER JOIN chat_members cm_self
       ON cm_self.chat_id = c.id AND cm_self.user_id = $1
     INNER JOIN chat_members cm_all
       ON cm_all.chat_id = c.id
     GROUP BY c.id, c.type, c.created_at, c.updated_at
     ORDER BY c.updated_at DESC, c.created_at DESC`,
    [userId]
  );
  return result.rows;
};
