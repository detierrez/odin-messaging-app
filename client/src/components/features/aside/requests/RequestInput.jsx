import { useState } from "react";
import { useSendRequest } from "@hooks";
import s from "./RequestInput.module.css";

export default function RequestInput() {
  const [username, setUsername] = useState("");
  const isValidUsername = !!username.trim();
  const sendRequestMutation = useSendRequest();

  return (
    <div className={s.container}>
      <input
        type="text"
        className={s.input}
        placeholder="Enter username"
        value={username}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
      />
      <button
        className={s.button}
        onClick={sendFriendRequest}
        disabled={!isValidUsername}
      >
        Send request
      </button>
    </div>
  );

  function sendFriendRequest() {
    if (isValidUsername) {
      sendRequestMutation.mutate(username);
      setUsername("");
    }
  }

  function handleChange(e) {
    setUsername(e.target.value);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") sendFriendRequest();
  }
}
