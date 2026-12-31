import {
  useChatProfile,
  useFriends,
  useOwnId,
  useSystemText,
  useTimeTag,
  useUser,
} from "@hooks";
import { merge } from "@utils";
import { Avatar, Loading } from "@components/common";
import s from "./InboxEntry.module.css";

export default function InboxEntry({ chat, isSelected, ...props }) {
  const { profile: { id: profileId, name, avatarUrl, isOnline } = {}, isLoading } =
    useChatProfile(chat, { waitAvatar: true });
  const { friends } = useFriends();
  const isGroup = Boolean(chat.groupId);
  const isFriend = !isGroup && Boolean(friends?.has(profileId));

  const message = chat.messages?.at(-1);
  const timeTag = useTimeTag(message?.sentAt ?? new Date());
  const isSystemMessage = message && message.type !== "USER_MESSAGE";

  return isLoading ? (
    <button
      type="button"
      className={merge(s.entry, isSelected && s.selected)}
      {...props}
    >
      <Loading className={s.avatar} />
      <Loading className={s.name} />
      <Loading className={s.date} />
      <Loading className={s.text} />
    </button>
  ) : (
    <button
      type="button"
      className={merge(s.entry, isSelected && s.selected)}
      {...props}
    >
      <Avatar
        className={s.avatar}
        src={avatarUrl}
        isGroup={isGroup}
        showStatus={isFriend}
        isOnline={isOnline}
      />
      <div className={s.name}>{name}</div>
      {message && <span className={s.date}>{timeTag}</span>}
      <div className={s.text}>
        {!message ? (
          <span className={s.system}>No messages yet</span>
        ) : isSystemMessage ? (
          <SystemText {...message} />
        ) : (
          <UserText {...message} />
        )}
      </div>
    </button>
  );
}

function UserText({ userId, content }) {
  const ownId = useOwnId();
  const authorName = useUser(userId).user?.name;

  return content ? (
    <>
      {userId === ownId && <span className={s.prepend}>You: </span>}
      {content}
    </>
  ) : (
    <span className={s.system}>
      {userId === ownId ? "You" : authorName} sent an attachment
    </span>
  );
}

function SystemText(message) {
  const text = useSystemText(message);
  return <span className={s.system}>{text}</span>;
}
