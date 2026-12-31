import { Fragment, useLayoutEffect, useRef, useState } from "react";
import {
  differenceInYears,
  format,
  isSameDay,
  isToday,
  isYesterday,
} from "date-fns";
import { cross } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import {
  useCurrentProfile,
  useMessages,
  useOwnId,
  useSelectedChat,
  useSystemText,
  useUser,
} from "@hooks";
import { IconButton, Loading, Modal } from "@components/common";
import s from "./History.module.css";

export default function History({ className }) {
  const { selectedChat } = useSelectedChat();
  const { profile: { isGroup } = {} } = useCurrentProfile();
  const {
    messages = [],
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useMessages(selectedChat);

  const scrollableRef = useRef(null);
  const snapshotHeight = useRef(0);

  useLayoutEffect(() => {
    const scrollable = scrollableRef.current;
    if (!scrollable) return;

    const { scrollHeight, scrollTop, clientHeight } = scrollable;
    const delta = scrollHeight - snapshotHeight.current;

    if (scrollHeight === clientHeight && hasNextPage && !isFetching) {
      fetchNextPage();
    }

    if (snapshotHeight.current - (scrollTop + clientHeight) <= 1) {
      scrollable.scrollTop = scrollHeight;
    } else if (delta > 0) {
      scrollable.scrollTop = scrollTop + delta;
    }

    snapshotHeight.current = scrollHeight;
  }, [messages, hasNextPage, isFetching, fetchNextPage]);

  return (
    <ul
      className={merge(className, s.history)}
      ref={scrollableRef}
      onScroll={handleScroll}
    >
      {messages.length === 0 ? (
        isFetching ? (
          <li
            className={s.loadingState}
            role="status"
            aria-label="Loading messages"
          >
            <span className={s.spinner} aria-hidden="true" />
          </li>
        ) : (
          <li className={s.emptyHistory}>No messages yet — say hello!</li>
        )
      ) : (
        <>
          {isFetchingNextPage && (
            <li
              className={s.loadingMore}
              role="status"
              aria-label="Loading older messages"
            >
              <span className={s.spinner} aria-hidden="true" />
            </li>
          )}
          <MessagesStrip messages={messages} isGroup={isGroup} />
        </>
      )}
    </ul>
  );

  function handleScroll() {
    if (scrollableRef.current.scrollTop <= 250 && hasNextPage && !isFetching) {
      fetchNextPage();
    }
  }
}

function MessagesStrip({ messages, isGroup }) {
  return messages.map((message, i) => {
    const { type, userId: authorId, sentAt } = message;
    const previous = messages[i - 1];
    const next = messages[i + 1];

    const showDayDivider = !previous || !isSameDay(previous.sentAt, sentAt);
    const sameDayAsPrev = !showDayDivider;
    const sameDayAsNext = next && isSameDay(sentAt, next.sentAt);

    return (
      <Fragment key={message.id}>
        {showDayDivider && (
          <li className={s.dayDivider}>
            <span>{formatDayLabel(sentAt)}</span>
          </li>
        )}
        {type === "USER_MESSAGE" ? (
          <UserMessage
            {...message}
            isGroup={isGroup}
            isContinuation={
              sameDayAsPrev &&
              previous?.type === "USER_MESSAGE" &&
              previous?.userId === authorId
            }
            hasContinuation={
              Boolean(sameDayAsNext) &&
              next?.type === "USER_MESSAGE" &&
              next?.userId === authorId
            }
          />
        ) : (
          <SystemMessage {...message} />
        )}
      </Fragment>
    );
  });
}

function UserMessage({
  userId: authorId,
  attachmentUrl,
  content,
  sentAt,
  isGroup,
  isContinuation,
  hasContinuation,
}) {
  const ownId = useOwnId();
  const isOwn = ownId === authorId;
  const showAuthorName = isGroup && !isOwn && !isContinuation;

  return (
    <li
      className={merge(
        s.message,
        isOwn && s.ownMessage,
        isContinuation && s.continuation,
      )}
    >
      {!isOwn && !hasContinuation && (
        <Avatar className={s.avatar} userId={authorId} />
      )}
      <div className={s.messageBox}>
        {showAuthorName && <AuthorLabel userId={authorId} />}
        {attachmentUrl && <Attachment src={attachmentUrl} />}
        {content && <pre className={s.content}>{content}</pre>}
        <div className={s.date}>{format(sentAt, "HH:mm")}</div>
      </div>
    </li>
  );
}

function Attachment({ src }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={s.attachmentButton}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        aria-label="View attachment"
      >
        <img className={s.attachment} src={src} alt="" />
      </button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)}>
        <div className={s.attachmentModal}>
          <IconButton
            className={s.closeButton}
            src={cross}
            alt="Close"
            aria-label="Close attachment view"
            onClick={() => setIsOpen(false)}
          />
          <img className={s.expandedAttachment} src={src} alt="" />
        </div>
      </Modal>
    </>
  );
}

function AuthorLabel({ userId }) {
  const { user } = useUser(userId);
  if (!user?.name) return null;
  return <div className={s.authorName}>{user.name}</div>;
}

function SystemMessage(message) {
  const text = useSystemText(message);
  return (
    <li className={s.systemMessage}>
      <span>{text}</span>
    </li>
  );
}

function Avatar({ userId, ...props }) {
  const { user, isLoading } = useUser(userId, { waitAvatar: true });

  return isLoading ? (
    <Loading {...props} />
  ) : (
    <img
      src={user?.avatarUrl || DEFAULT_USER_AVATAR}
      alt=""
      onError={(e) => {
        e.currentTarget.src = DEFAULT_USER_AVATAR;
      }}
      {...props}
    />
  );
}

function formatDayLabel(date) {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return differenceInYears(new Date(), date) < 1
    ? format(date, "MMMM d")
    : format(date, "MMMM d, yyyy");
}
