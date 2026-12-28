import { useState } from "react";
import { cross } from "@lib/icons";
import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useCurrentProfile, useUpdateGroup } from "@hooks";
import {
  ControlLabel,
  IconButton,
  Loading,
  Modal,
  SelectableImage,
  Surface,
} from "@components/common";
import Members from "./Members";
import AddMembers from "./AddMembers";
import s from "./Profile.module.css";

export default function Profile({ className, onClose }) {
  const [isModal, setIsModal] = useState(false);

  const updateGroupMutation = useUpdateGroup();

  const {
    profile: {
      id: profileId,
      username,
      name,
      avatarUrl,
      description,
      isGroup,
      isDirect,
      isAdmin,
    } = {},
    isLoading,
  } = useCurrentProfile();

  const fallbackAvatar = isDirect ? DEFAULT_USER_AVATAR : DEFAULT_GROUP_AVATAR;

  return (
    <Surface className={merge(className, s.menu)}>
      <div className={s.heading}>
        <IconButton
          variant="cancelPadding"
          className={s.button}
          src={cross}
          alt="Close info"
          title="Close info"
          onClick={onClose}
        />
        <span>Conversation info</span>
      </div>

      {isLoading ? (
        <>
          <Loading className={s.avatar} />
          <Loading className={s.skeletonTitle} />
          <Loading className={s.skeletonHandle} />
        </>
      ) : (
        <>
          <SelectableImage
            className={s.avatar}
            text="Change picture"
            placeholder={avatarUrl || fallbackAvatar}
            disabled={!isAdmin}
            onChange={handleSubmit("file")}
          />

          <div className={s.nameWrapper}>
            {isAdmin && <div className={s.editButton}></div>}
            <ControlLabel
              className={s.editButton}
              defaultValue={name ?? ""}
              disabled={!isAdmin}
              onSubmit={handleSubmit("name")}
              renderInput={(props) => (
                <input
                  className={s.name}
                  placeholder="Add a subject"
                  {...props}
                />
              )}
            />
          </div>

          {username && <span className={s.username}>@{username}</span>}

          {(description || isAdmin) && (
            <>
              <div className={s.statusHeading}>
                {isDirect ? "Status" : "Description"}
              </div>
              <div className={s.descriptionWrapper}>
                <ControlLabel
                  defaultValue={description ?? ""}
                  disabled={!isAdmin}
                  onSubmit={handleSubmit("description")}
                  renderInput={(props) => (
                    <textarea
                      className={s.description}
                      placeholder="Add a description"
                      {...props}
                    />
                  )}
                />
              </div>
            </>
          )}

          {isGroup && <Members onMoreClick={handleMoreMembersClick} />}
          {isGroup && (
            <Modal isOpen={isModal} onClose={handleModalClose}>
              <AddMembers
                className={s.addMembers}
                onCancelClick={handleModalClose}
              />
            </Modal>
          )}
        </>
      )}
    </Surface>
  );

  function handleSubmit(field) {
    return async (value) => {
      return await updateGroupMutation.mutateAsync({
        groupId: profileId,
        [field]: value,
      });
    };
  }

  function handleMoreMembersClick(e) {
    e.stopPropagation();
    setIsModal(true);
  }

  function handleModalClose() {
    setIsModal(false);
  }
}
