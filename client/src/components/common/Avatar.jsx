import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import s from "./Avatar.module.css";

export default function Avatar({
  className,
  src,
  alt = "",
  isGroup = false,
  showStatus = false,
  isOnline = false,
  ...props
}) {
  const fallbackAvatar = isGroup ? DEFAULT_GROUP_AVATAR : DEFAULT_USER_AVATAR;

  return (
    <div className={merge(s.wrapper, className)} {...props}>
      <img
        className={s.image}
        src={src || fallbackAvatar}
        alt={alt}
        onError={(e) => {
          e.currentTarget.src = fallbackAvatar;
        }}
      />
      {showStatus && (
        <span
          className={merge(s.statusIndicator, isOnline && s.online)}
          aria-label={isOnline ? "Online" : "Offline"}
        />
      )}
    </div>
  );
}
