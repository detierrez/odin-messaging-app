import { fetchBackend } from "./client";

export const groupsApi = {
  async getGroup(groupId, signal) {
    const { group } = await fetchBackend(`/groups/${groupId}`, { signal });
    return group;
  },

  createGroup(name, description, memberIds, file, signal) {
    const formData = new FormData();
    formData.append("name", name);
    formData.append("description", description);
    file && formData.append("avatar", file);
    memberIds.forEach((id) => formData.append("memberIds", id));

    return fetchBackend("/groups", { body: formData, signal });
  },

  updateGroup(groupId, { name, description: desc, file }, signal) {
    const formData = new FormData();
    (name || name === "") && formData.append("name", name);
    (desc || desc === "") && formData.append("description", desc);
    file && formData.append("avatar", file);

    return fetchBackend(`/groups/${groupId}`, {
      method: "PATCH",
      body: formData,
      signal,
    });
  },

  leaveGroup(groupId, signal) {
    return fetchBackend(`/groups/${groupId}/members/me`, {
      method: "DELETE",
      signal,
    });
  },

  closeGroup(groupId, signal) {
    return fetchBackend(`/groups/${groupId}`, {
      body: { isActive: false },
      method: "PATCH",
      signal,
    });
  },

  addMember(groupId, memberId, signal) {
    return fetchBackend(`/groups/${groupId}/members`, {
      body: { memberId },
      signal,
    });
  },

  updateMember(groupId, memberId, role, signal) {
    return fetchBackend(`/groups/${groupId}/members/${memberId}`, {
      body: { role },
      method: "PATCH",
      signal,
    });
  },

  removeMember(groupId, memberId, signal) {
    return fetchBackend(`/groups/${groupId}/members/${memberId}`, {
      method: "DELETE",
      signal,
    });
  },
};
