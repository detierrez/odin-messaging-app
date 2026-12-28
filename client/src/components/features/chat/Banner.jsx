import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import {
  useCloseGroup,
  useCurrentProfile,
  useLeaveGroup,
  useRemoveFriend,
  useSendRequest,
} from "@hooks";
import { Dropdown, IconButton, Loading, Surface } from "@components/common";
import s from "./Banner.module.css";

export default function Banner({ className, onInfoClick }) {
  const {
    profile: {
      name,
      username,
      avatarUrl,
      isGroup,
      isActive,
      isOnline,
      memberships,
    } = {},
    isLoading,
  } = useCurrentProfile();

  const fallbackAvatar = isGroup ? DEFAULT_GROUP_AVATAR : DEFAULT_USER_AVATAR;
  const memberCount = memberships?.length ?? 0;
  const subtitle = isGroup
    ? isActive
      ? `${memberCount} ${memberCount === 1 ? "member" : "members"}`
      : "Inactive group"
    : isActive
      ? username && `@${username}`
      : "Not currently friends";

  return isLoading ? (
    <Surface className={merge(className, s.banner)}>
      <Loading className={s.avatar} />
      <div className={s.titleGroup}>
        <Loading className={s.skeletonName} />
        <Loading className={s.skeletonSubtitle} />
      </div>
      <IconButton variant="loading cancelPadding" />
    </Surface>
  ) : (
    <Surface className={merge(className, s.banner)}>
      <button
        type="button"
        className={s.identityButton}
        onClick={onInfoClick}
        title="View conversation info"
      >
        <div className={s.avatarWrapper}>
          <img
            className={s.avatar}
            src={avatarUrl || fallbackAvatar}
            alt=""
            onError={(e) => {
              e.currentTarget.src = fallbackAvatar;
            }}
          />
          {!isGroup && (
            <span
              className={merge(s.statusIndicator, isOnline && s.online)}
              aria-label={isOnline ? "Online" : "Offline"}
            />
          )}
        </div>
        <div className={s.titleGroup}>
          <span className={s.name}>{name}</span>
          {subtitle && <span className={s.subtitle}>{subtitle}</span>}
        </div>
      </button>
      <Dropdown>
        <button onClick={onInfoClick}>Conversation info</button>
        {isGroup ? <GroupOptions /> : <DirectOptions />}
      </Dropdown>
    </Surface>
  );
}

function GroupOptions() {
  const {
    profile: { id: groupId, isAdmin, isActive },
  } = useCurrentProfile();
  const leaveGroupMutation = useLeaveGroup();
  const closeGroupMutation = useCloseGroup();

  if (!isActive) return null;

  return (
    <>
      <button onClick={handleLeave}>Leave group</button>
      {isAdmin && <button onClick={handleClose}>Close group</button>}
    </>
  );

  function handleLeave() {
    leaveGroupMutation.mutate(groupId);
  }

  function handleClose() {
    closeGroupMutation.mutate(groupId);
  }
}

function DirectOptions() {
  const {
    profile: { id: profileId, username, isActive },
  } = useCurrentProfile();
  const removeFriendMutation = useRemoveFriend();
  const sendRequestMutation = useSendRequest();

  return isActive ? (
    <button onClick={handleUnfriend}>Unfriend</button>
  ) : (
    <button onClick={handleSendRequest}>Add friend</button>
  );

  function handleUnfriend() {
    removeFriendMutation.mutate(profileId);
  }

  function handleSendRequest() {
    sendRequestMutation.mutate(username);
  }
}
