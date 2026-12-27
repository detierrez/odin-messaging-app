import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useCurrentProfile } from "@hooks";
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
        <img
          className={s.avatar}
          src={avatarUrl || fallbackAvatar}
          alt=""
          onError={(e) => {
            e.currentTarget.src = fallbackAvatar;
          }}
        />
        <div className={s.titleGroup}>
          <span className={s.name}>{name}</span>
          {subtitle && <span className={s.subtitle}>{subtitle}</span>}
        </div>
      </button>
      <Options onInfoClick={onInfoClick} />
    </Surface>
  );
}

function Options({ onInfoClick }) {
  const {
    profile: { id: _profileId, isGroup, isActive, isAdmin },
  } = useCurrentProfile();

  if (isGroup && !isActive) return null;

  return (
    <Dropdown>
      <button onClick={onInfoClick}>Conversation info</button>
      {isGroup ? (
        <>
          <button onClick={handleLeave}>Leave group</button>
          {isAdmin && <button onClick={handleClose}>Close group</button>}
        </>
      ) : (
        <>
          {isActive ? (
            <button onClick={handleUnfriend}>Unfriend</button>
          ) : (
            <button onClick={handleSendRequest}>Add friend</button>
          )}
        </>
      )}
    </Dropdown>
  );

  function handleUnfriend() {
    // removeFriend(_profileId); // APICALL
  }

  function handleSendRequest() {
    // sendRequest(_profileId);
  }

  function handleLeave() {
    // leaveGroup(_profileId);
  }

  function handleClose() {
    // closeGroup(_profileId);
  }
}
