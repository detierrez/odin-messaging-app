import { arrowLeft, check, cross } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { useRequests, useRespondToRequest, useUser } from "@hooks";
import { IconButton, Loading } from "@components/common";
import { Menu, MenuTitle } from "../shared";
import RequestInput from "./RequestInput";
import s from "./AddFriendMenu.module.css";

export default function AddFriendMenu({ onGoBackClick, ...props }) {
  const { requests: { sentTo = new Set(), receivedFrom = new Set() } = {} } =
    useRequests();

  const receivedCount = receivedFrom.size;
  const sentCount = sentTo.size;
  const hasAnyRequests = receivedCount > 0 || sentCount > 0;

  return (
    <Menu {...{ ...props }}>
      <MenuTitle src={arrowLeft} alt="back" onClick={onGoBackClick}>
        Add friends
      </MenuTitle>

      <RequestInput />

      {!hasAnyRequests ? (
        <div className={s.emptyRequests}>
          <p className={s.emptyTitle}>No pending requests</p>
          <p className={s.emptySubtitle}>
            Enter a friend&apos;s username above to send an invitation.
          </p>
        </div>
      ) : (
        <div className={s.requests}>
          {receivedCount > 0 && (
            <div className={s.section}>
              <p className={s.requestCount}>
                Pending requests · {receivedCount}
              </p>
              <div className={s.list}>
                {Array.from(receivedFrom).map((senderId) => (
                  <RequestEntry
                    userId={senderId}
                    type="received"
                    key={senderId}
                  />
                ))}
              </div>
            </div>
          )}

          {sentCount > 0 && (
            <div className={s.section}>
              <p className={s.requestCount}>Sent requests · {sentCount}</p>
              <div className={s.list}>
                {Array.from(sentTo).map((receiverId) => (
                  <RequestEntry
                    userId={receiverId}
                    type="sent"
                    key={receiverId}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Menu>
  );
}

function RequestEntry({ userId, type }) {
  const { user: { name, username, avatarUrl } = {}, isLoading } = useUser(
    userId,
    { waitAvatar: true },
  );
  const requestMutation = useRespondToRequest();

  return isLoading ? (
    <div className={s.entry}>
      <Loading className={s.avatar} />
      <Loading className={s.skeletonName} />
      {type === "received" && <IconButton variant="loading cancelPadding" />}
      <IconButton variant="loading cancelPadding" />
    </div>
  ) : (
    <div className={s.entry}>
      <img
        className={s.avatar}
        src={avatarUrl || DEFAULT_USER_AVATAR}
        alt=""
        onError={(e) => {
          e.currentTarget.src = DEFAULT_USER_AVATAR;
        }}
      />
      <div className={s.userInfo}>
        <div className={s.name}>{name}</div>
        {username && <div className={s.handle}>@{username}</div>}
      </div>
      {type === "received" && (
        <IconButton
          className={s.acceptButton}
          variant="cancelPadding"
          src={check}
          alt="Accept request"
          title="Accept request"
          data-accept=""
          data-user-id={userId}
          onClick={handleRequestClick}
        />
      )}
      <IconButton
        className={s.declineButton}
        variant="cancelPadding"
        src={cross}
        alt={type === "received" ? "Decline request" : "Cancel request"}
        title={type === "received" ? "Decline request" : "Cancel request"}
        data-user-id={userId}
        onClick={handleRequestClick}
      />
    </div>
  );

  function handleRequestClick(e) {
    const { accept, userId } = e.currentTarget.dataset;
    requestMutation.mutate({ accept: accept !== undefined, userId });
  }
}
