import { useEffect, useState } from "react";
import { LOGO } from "@lib/images";
import { merge } from "@utils";
import { useSelectedChat } from "@hooks";
import { Collapsible } from "@components/common";
import Banner from "./Banner";
import History from "./History";
import TextBox from "./TextBox";
import Profile from "./slider/Profile";
import s from "./View.module.css";

export default function View({ className }) {
  const [isOpen, setIsOpen] = useState(false);
  const { selectedChat } = useSelectedChat();

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => setIsOpen(false));
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedChat]);

  if (!selectedChat) {
    return (
      <div className={merge(className, s.welcome)}>
        <div className={s.welcomeBadge}>
          <img className={s.welcomeLogo} src={LOGO} alt="" />
        </div>
        <h2 className={s.welcomeTitle}>Your messages</h2>
        <p className={s.welcomeSubtitle}>
          Select a conversation from the sidebar or add a friend to start
          chatting in real time.
        </p>
      </div>
    );
  }

  return (
    <Collapsible
      className={className}
      isOpen={isOpen}
      expandedContent={
        <Profile className={s.details} onClose={handleCloseProfile} />
      }
      key={selectedChat}
    >
      <div className={s.view}>
        <Banner className={s.banner} onInfoClick={handleClickInfo} />
        <History className={s.history} />
        <TextBox className={s.textBox} />
      </div>
    </Collapsible>
  );

  function handleCloseProfile() {
    setIsOpen(false);
  }

  function handleClickInfo() {
    setIsOpen((open) => !open);
  }
}
