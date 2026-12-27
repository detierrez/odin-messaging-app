import { useState } from "react";
import { cross, filter, search } from "@lib/icons";
import { LOGO } from "@lib/images";
import { merge } from "@utils";
import { useChats, useSelectedChat } from "@hooks";
import { Dropdown, IconButton, Input, Loading } from "@components/common";
import InboxEntry from "./InboxEntry";
import s from "./InboxMenu.module.css";

export default function InboxMenu({
  className,
  onAddFriendClick,
  onAddGroupClick,
  ...props
}) {
  const { selectedChat, setSelectedChat } = useSelectedChat();
  const { chats = {}, isLoading } = useChats();
  const [searchText, setSearchText] = useState("");

  const chatList = Object.values(chats).toSorted((a, b) => {
    const timeA = a.messages?.at(-1)?.sentAt ?? "";
    const timeB = b.messages?.at(-1)?.sentAt ?? "";
    return timeB.localeCompare(timeA);
  });

  return (
    <div className={merge(className, s.menu)} {...{ ...props }}>
      <div className={s.headerRow}>
        <div className={s.brand}>
          <img className={s.logo} src={LOGO} alt="" />
          <h1 className={s.title}>Odinbox</h1>
        </div>
        <Dropdown className={s.button}>
          <button onClick={onAddFriendClick}>Add friends</button>
          <button onClick={onAddGroupClick}>New group</button>
        </Dropdown>
      </div>

      <div className={s.searchRow}>
        <Input
          className={s.search}
          placeholder="Search conversations"
          icon={search}
          value={searchText}
          buttonIcon={cross}
          buttonAlt="Clear search"
          onChange={handleSearchChange}
          onIconClick={handleClearSearch}
        />
        <IconButton
          variant="cancelPadding"
          className={s.filter}
          src={filter}
          alt="Filter conversations"
          title="Filter conversations"
        />
      </div>

      {isLoading ? (
        <div className={s.list}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <div className={s.skeletonRow} key={idx}>
              <Loading className={s.skeletonAvatar} />
              <div className={s.skeletonLines}>
                <Loading className={s.skeletonTitle} />
                <Loading className={s.skeletonPreview} />
              </div>
            </div>
          ))}
        </div>
      ) : chatList.length === 0 ? (
        <div className={s.emptyState}>
          <p className={s.emptyTitle}>No conversations yet</p>
          <p className={s.emptySubtitle}>
            Add a friend or start a group to begin chatting.
          </p>
          <div className={s.emptyActions}>
            <button
              type="button"
              className={s.emptyPrimary}
              onClick={onAddFriendClick}
            >
              Add friends
            </button>
            <button
              type="button"
              className={s.emptySecondary}
              onClick={onAddGroupClick}
            >
              New group
            </button>
          </div>
        </div>
      ) : (
        <div className={s.list}>
          {chatList.map((chat) => (
            <InboxEntry
              chat={chat}
              isSelected={selectedChat === chat.id}
              onClick={handleEntryClick(chat.id)}
              key={chat.id}
            />
          ))}
        </div>
      )}
    </div>
  );

  function handleSearchChange(e) {
    setSearchText(e.target.value);
  }

  function handleClearSearch() {
    setSearchText("");
  }

  function handleEntryClick(id) {
    return () => setSelectedChat(id);
  }
}
