import { useState } from "react";
import { cross } from "@lib/icons";
import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import { useCurrentProfile } from "@hooks";
import {
  ControlLabel,
  IconButton,
  Modal,
  SelectableImage,
  Surface,
} from "@components/common";
import Members from "./Members";
import AddMembers from "./AddMembers";
import s from "./Profile.module.css";

export default function Profile({ className, onClose }) {
  const [isModal, setIsModal] = useState(false);

  const {
    profile: {
      id: _profileId,
      username,
      name,
      avatarUrl,
      description,
      isDirect,
      isAdmin,
    } = {},
  } = useCurrentProfile();

  return (
    <Surface className={merge(className, s.menu)}>
      <div className={s.heading}>
        <IconButton
          variant="cancelPadding"
          className={s.button}
          src={cross}
          alt="back"
          onClick={onClose}
        />
        <span>Chat info.</span>
      </div>
      <SelectableImage
        className={s.avatar}
        text="Change picture"
        placeholder={
          avatarUrl ?? (isDirect ? DEFAULT_USER_AVATAR : DEFAULT_GROUP_AVATAR)
        }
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
            {username ? "Status" : "Description"}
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

      {!isDirect && <Members onMoreClick={handleMoreMembersClick} />}
      {!isDirect && (
        <Modal isOpen={isModal} onClose={handleModalClose}>
          <AddMembers
            className={s.addMembers}
            onCancelClick={handleModalClose}
          />
        </Modal>
      )}
    </Surface>
  );

  function handleSubmit(_field) {
    return async (_value) => {
      // return await updateGroup(_profileId, { [_field]: _value }); // APICALL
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
