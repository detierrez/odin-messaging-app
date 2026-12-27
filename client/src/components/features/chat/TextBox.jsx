import { useEffect, useMemo, useRef, useState } from "react";
import { attach, cross, send } from "@lib/icons";
import { merge } from "@utils";
import { useCurrentProfile, useSelectedChat, useSendMessage } from "@hooks";
import { IconButton } from "@components/common";
import s from "./TextBox.module.css";

export default function TextBox({ className }) {
  const { selectedChat } = useSelectedChat();
  const { profile: { isActive } = {}, isLoading } = useCurrentProfile();
  const sendMessageMutation = useSendMessage();
  const [drafts, setDrafts] = useState({});
  const [attachment, setAttachment] = useState(null);
  const attachmentRef = useRef(null);
  const textareaRef = useRef(null);

  const content = drafts[selectedChat] || "";
  const canSend = content.trim().length > 0 || Boolean(attachment);

  const previewUrl = useMemo(
    () => attachment && URL.createObjectURL(attachment),
    [attachment],
  );

  useEffect(
    () => () => previewUrl && URL.revokeObjectURL(previewUrl),
    [previewUrl],
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [content]);

  if (isLoading) return null;

  if (!isActive) {
    return (
      <div className={merge(className, s.inactiveNotice)}>
        You can no longer send messages in this conversation.
      </div>
    );
  }

  return (
    <div className={merge(className, s.box)}>
      {attachment && (
        <div className={s.topRow}>
          <div className={s.previewContainer}>
            <img className={s.preview} src={previewUrl} alt="Attached file" />
            <IconButton
              className={s.removeAttachment}
              src={cross}
              alt="Remove attachment"
              title="Remove attachment"
              onClick={handleRemoveAttachment}
            />
          </div>
        </div>
      )}
      <div className={s.botRow}>
        <label
          className={s.attachment}
          htmlFor="attachment"
          title="Attach image"
        >
          <img className={s.attachmentIcon} src={attach} alt="Attach" />
          <input
            type="file"
            accept="image/*"
            id="attachment"
            className={s.attachmentInput}
            onChange={handleAttachmentChange}
            ref={attachmentRef}
          />
        </label>
        <textarea
          className={s.input}
          name="text"
          id="text"
          rows={1}
          placeholder="Write a message..."
          value={content}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          ref={textareaRef}
        />
        <IconButton
          className={merge(s.send, canSend && s.active)}
          src={send}
          alt="Send message"
          title="Send message"
          disabled={!canSend}
          onClick={handleSendClick}
        />
      </div>
    </div>
  );

  function handleKeyDown(e) {
    if (e.key !== "Enter" || e.shiftKey) return;

    e.preventDefault();
    sendMessage();
  }

  function updateActiveDraft(text) {
    setDrafts((prev) => ({ ...prev, [selectedChat]: text }));
  }

  function handleInputChange(e) {
    updateActiveDraft(e.target.value);
  }

  function handleSendClick() {
    sendMessage();
  }

  function handleAttachmentChange(e) {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setAttachment(selectedFile);
    }
  }

  function removeAttachment() {
    setAttachment(null);
    if (attachmentRef.current) {
      attachmentRef.current.value = "";
    }
  }

  function handleRemoveAttachment() {
    removeAttachment();
  }

  function sendMessage() {
    if (!canSend) return;

    const chatId = selectedChat;
    const messageContent = content;
    const messageAttachment = attachment;

    updateActiveDraft("");
    removeAttachment();
    sendMessageMutation.mutate(
      {
        chatId,
        content: messageContent,
        attachment: messageAttachment,
      },
      {
        onError: () => {
          setDrafts((prev) => ({
            ...prev,
            [chatId]: prev[chatId] || messageContent,
          }));
        },
      },
    );
  }
}
