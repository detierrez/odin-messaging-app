import { useState } from "react";
import { arrowRight, cross, search } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useFriends, useUser } from "@hooks";
import { IconButton, Input, Loading } from "@components/common";
import { Menu, MenuTitle } from "../shared";
import s from "./MemberSelect.module.css";

export default function MemberSelect({
  isButtonDisabled,
  checkSelected,
  selectMember,
  onCancelClick,
  onNextClick,
  ...props
}) {
  const [searchText, setSearchText] = useState("");
  const { friends = new Set(), isLoading } = useFriends();
  const friendsCount = friends.size;

  return (
    <Menu {...{ ...props }}>
      <MenuTitle src={cross} alt="cancel" onClick={onCancelClick}>
        Select members
      </MenuTitle>
      <Input
        className={s.search}
        placeholder="Search friends"
        icon={search}
        value={searchText}
        buttonIcon={cross}
        buttonAlt="Clear search"
        onChange={handleSearchChange}
        onIconClick={handleSearchCancel}
      />

      {isLoading ? (
        <div className={s.list}>
          {[0, 1, 2].map((idx) => (
            <div className={s.entry} key={idx}>
              <Loading className={s.checkbox} />
              <Loading className={s.avatar} />
              <Loading className={s.skeletonName} />
            </div>
          ))}
        </div>
      ) : friendsCount === 0 ? (
        <p className={s.placeholderText}>
          Add friends first to create a group.
        </p>
      ) : (
        <>
          <div className={s.subheading}>Friends · {friendsCount}</div>
          <div className={s.list}>
            {[...friends].map((friendId) => (
              <FriendEntry
                key={friendId}
                friendId={friendId}
                isSelected={checkSelected(friendId)}
                onClick={() => selectMember(friendId)}
              />
            ))}
          </div>
        </>
      )}
      <IconButton
        className={s.button}
        variant="accent"
        src={arrowRight}
        alt="Next"
        title="Continue to group details"
        onClick={onNextClick}
        disabled={isButtonDisabled}
      />
    </Menu>
  );

  function handleSearchChange(e) {
    setSearchText(e.target.value);
  }

  function handleSearchCancel() {
    setSearchText("");
  }
}

function FriendEntry({ friendId, isSelected, ...props }) {
  const { user, isLoading } = useUser(friendId, { waitAvatar: true });

  return isLoading ? (
    <button type="button" className={s.entry} {...props}>
      <Loading className={s.checkbox} />
      <Loading className={s.avatar} />
      <Loading className={s.skeletonName} />
    </button>
  ) : (
    <button
      type="button"
      className={merge(s.entry, isSelected && s.selectedEntry)}
      {...props}
    >
      <input
        className={s.checkbox}
        type="checkbox"
        name="membersIds"
        checked={isSelected}
        readOnly
      />
      <img
        className={s.avatar}
        src={user.avatarUrl || DEFAULT_USER_AVATAR}
        alt=""
        onError={(e) => {
          e.currentTarget.src = DEFAULT_USER_AVATAR;
        }}
      />
      <div className={s.name}>{user.name}</div>
    </button>
  );
}
