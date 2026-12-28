import { useState } from "react";
import { cross, plus, search } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useAddMember, useCurrentProfile, useFriends, useUser } from "@hooks";
import { IconButton, Input, Loading, Surface } from "@components/common";
import s from "./AddMembers.module.css";

export default function AddMembers({ className, onCancelClick, ...props }) {
  const { friends } = useFriends();
  const { profile: { id: groupId, memberships } = {} } = useCurrentProfile();
  const [searchText, setSearchText] = useState("");

  const nonMembers = new Set(friends);
  memberships?.forEach((m) => nonMembers.delete(m.userId));

  return (
    <Surface className={merge(className, s.menu)} {...{ ...props }}>
      <div className={s.heading}>
        <IconButton
          variant="cancelPadding"
          src={cross}
          alt="Close"
          onClick={onCancelClick}
        />
        <span>Add members</span>
      </div>

      <Input
        className={s.search}
        placeholder="Search friends"
        icon={search}
        value={searchText}
        buttonIcon={cross}
        buttonAlt="Clear search"
        onChange={(e) => setSearchText(e.target.value)}
        onIconClick={() => setSearchText("")}
      />

      <div className={s.subHeading}>Friends · {nonMembers.size}</div>

      {nonMembers.size === 0 ? (
        <p className={s.placeholderText}>
          All of your friends are already in this group.
        </p>
      ) : (
        <div className={s.list}>
          {[...nonMembers].map((userId) => (
            <InvitationEntry groupId={groupId} userId={userId} key={userId} />
          ))}
        </div>
      )}
    </Surface>
  );
}

function InvitationEntry({ groupId, userId }) {
  const { user, isLoading } = useUser(userId, { waitAvatar: true });
  const addMemberMutation = useAddMember();

  return isLoading ? (
    <button type="button" className={s.entry}>
      <Loading className={s.avatar} />
      <Loading className={s.skeletonName} />
      <Loading className={s.addIcon} />
    </button>
  ) : (
    <button type="button" className={s.entry} onClick={handleClick}>
      <img
        className={s.avatar}
        src={user.avatarUrl || DEFAULT_USER_AVATAR}
        alt=""
        onError={(e) => {
          e.currentTarget.src = DEFAULT_USER_AVATAR;
        }}
      />
      <div className={s.name}>{user.name}</div>
      <img className={s.addIcon} src={plus} alt="Add" />
    </button>
  );

  function handleClick() {
    addMemberMutation.mutate({ groupId, memberId: userId });
  }
}
