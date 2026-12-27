import { useChats, useFriends, useOwnId } from "./useQueries";
import { useSelectedChat } from "./useContext";
import { useChatProfile } from "./useChatProfile";

export function useCurrentProfile({ waitAvatar } = {}) {
  const ownId = useOwnId();
  const { selectedChat } = useSelectedChat();
  const {
    chats: { [selectedChat]: currentChat = {} } = {},
    isLoading: isLoadingChats,
  } = useChats();

  const profileQuery = useChatProfile(currentChat, {
    waitAvatar,
  });
  const { profile, isLoading: isLoadingProfile } = profileQuery;

  const { friends, isLoading: isLoadingFriends } = useFriends();

  const isGroup = !!currentChat.groupId;
  const isDirect = !isGroup;
  const role = profile?.memberships?.find((m) => m.userId === ownId)?.role;
  const isActive = isGroup ? !!role : Boolean(friends?.has(profile?.id));
  const isAdmin = role === "ADMIN";

  return {
    ...profileQuery,
    profile: {
      ...profile,
      isGroup,
      isDirect,
      isActive,
      isAdmin,
    },
    isLoading: isLoadingFriends || isLoadingChats || isLoadingProfile,
  };
}
