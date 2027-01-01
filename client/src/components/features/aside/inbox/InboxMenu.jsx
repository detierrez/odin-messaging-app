import { useState } from "react";
import { check, cross, filter, search } from "@lib/icons";
import { LOGO } from "@lib/images";
import { merge } from "@utils";
import { useChats, useFriends, useOwnId, useSelectedChat } from "@hooks";
import { Dropdown, Input } from "@components/common";
import InboxEntry from "./InboxEntry";
import s from "./InboxMenu.module.css";

const FILTERS = Object.freeze([
  { id: "all", label: "All" },
  { id: "friends", label: "Friends" },
  { id: "groups", label: "Groups" },
]);

export default function InboxMenu({
  className,
  onAddFriendClick,
  onAddGroupClick,
  ...props
}) {
  const { selectedChat, setSelectedChat } = useSelectedChat();
  const { chats = {}, isLoading } = useChats();
  const { friends } = useFriends();
  const ownId = useOwnId();
  const [searchText, setSearchText] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const chatList = Object.values(chats).toSorted((a, b) => {
    const timeA = a.messages?.at(-1)?.sentAt ?? "";
    const timeB = b.messages?.at(-1)?.sentAt ?? "";
    return timeB.localeCompare(timeA);
  });

  const filteredChats = chatList.filter((chat) => {
    if (activeFilter === "groups") return Boolean(chat.groupId);
    if (activeFilter === "friends") {
      if (chat.groupId) return false;
      const otherId = chat.friendAId === ownId ? chat.friendBId : chat.friendAId;
      return Boolean(friends?.has(otherId));
    }
    return true;
  });

  const isFiltered = activeFilter !== "all";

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
        <Dropdown
          className={merge(s.filter, isFiltered && s.active)}
          icon={filter}
          alt="Filter conversations"
          title="Filter conversations"
        >
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={merge(
                s.filterOption,
                activeFilter === id && s.filterSelected,
              )}
              aria-pressed={activeFilter === id}
              onClick={handleFilterClick(id)}
            >
              <span>{label}</span>
              {activeFilter === id && (
                <img className={s.filterCheck} src={check} alt="" />
              )}
            </button>
          ))}
        </Dropdown>
      </div>

      {isLoading ? (
        <div className={s.loadingState}>
          <span className={s.spinner} aria-hidden="true" />
        </div>
      ) : filteredChats.length === 0 ? (
        <div className={s.emptyState}>
          {isFiltered && chatList.length > 0 ? (
            <>
              <p className={s.emptyTitle}>No matching conversations</p>
              <p className={s.emptySubtitle}>
                Try changing the filter or view all conversations.
              </p>
              <div className={s.emptyActions}>
                <button
                  type="button"
                  className={s.emptySecondary}
                  onClick={handleFilterClick("all")}
                >
                  Show all
                </button>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      ) : (
        <div className={s.list}>
          {filteredChats.map((chat) => (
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

  function handleFilterClick(id) {
    return () => setActiveFilter(id);
  }

  function handleEntryClick(id) {
    return () => setSelectedChat(id);
  }
}
