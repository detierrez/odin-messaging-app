import { fetchBackend } from "./client";

export const chatsApi = {
  async getInbox(signal) {
    const { chats } = await fetchBackend("/chats", { signal });
    return chats;
  },

  async loadMessages(chatId, cursor, limit = 10, signal) {
    const { messages } = await fetchBackend(
      `/chats/${chatId}/messages?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`,
      { signal },
    );
    return messages;
  },

  postMessage(chatId, content, attachment, signal) {
    const formData = new FormData();
    const trimmedContent = content?.trim();
    if (trimmedContent) {
      formData.append("content", trimmedContent);
    }
    if (attachment) {
      formData.append("attachment", attachment);
    }
    return fetchBackend(`/chats/${chatId}/messages`, {
      body: formData,
      signal,
    });
  },
};
