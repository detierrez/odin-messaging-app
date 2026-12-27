import { useNavigate } from "react-router";
import { logout } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useOwnId, useUser } from "@hooks";
import { IconButton, Loading } from "@components/common";
import s from "./ProfileControls.module.css";

export default function ProfileControls({
  className,
  onProfileClick,
  ...props
}) {
  const navigate = useNavigate();
  const ownId = useOwnId();
  const {
    isLoading,
    user: { avatarUrl, name, username } = {},
  } = useUser(ownId, {
    waitAvatar: true,
  });

  return (
    <div className={merge(className, s.controls)} {...{ ...props }}>
      <button
        type="button"
        className={s.profileButton}
        onClick={onProfileClick}
        title="Edit profile"
      >
        {isLoading ? (
          <>
            <Loading className={s.avatar} />
            <div className={s.userMeta}>
              <Loading className={s.skeletonName} />
              <Loading className={s.skeletonHandle} />
            </div>
          </>
        ) : (
          <>
            <img
              className={s.avatar}
              src={avatarUrl || DEFAULT_USER_AVATAR}
              alt=""
              onError={(e) => {
                e.currentTarget.src = DEFAULT_USER_AVATAR;
              }}
            />
            <div className={s.userMeta}>
              <span className={s.displayName}>{name}</span>
              {username && <span className={s.handle}>@{username}</span>}
            </div>
          </>
        )}
      </button>

      <IconButton
        className={s.logout}
        src={logout}
        alt="Log out"
        title="Log out"
        onClick={handleLogoutClick}
      />
    </div>
  );

  function handleLogoutClick() {
    navigate("/logout");
  }
}
