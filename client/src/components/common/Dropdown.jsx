import { moreVertical } from "@lib/icons";
import { merge } from "@utils";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import IconButton from "./IconButton";
import Surface from "./Surface";
import s from "./Dropdown.module.css";

const DropdownState = Object.freeze({
  CLOSED: "closed",
  OPEN: "open",
  CLOSING: "closing",
});

export default function Dropdown({
  className,
  icon = moreVertical,
  alt = "more",
  title,
  children,
}) {
  const [status, setStatus] = useState(DropdownState.CLOSED);
  const buttonRef = useRef(null);
  const contentRef = useRef(null);
  const isVisible = status !== DropdownState.CLOSED;

  useLayoutEffect(() => {
    if (!isVisible) return;

    // Calculate rendering position
    const button = buttonRef.current;
    const content = contentRef.current;
    const rect = button.getBoundingClientRect();
    const { bottom, left, right } = rect;
    const { scrollY, scrollX, innerWidth } = window;
    const { offsetWidth: contentWidth } = content;

    content.style.top = `${bottom + scrollY + 4}px`;

    const overflowX = left + contentWidth > innerWidth;
    content.style.left = `${scrollX + (overflowX ? right - contentWidth : left)}px`;
  }, [isVisible]);

  useLayoutEffect(() => {
    if (status !== DropdownState.OPEN) return;

    const button = buttonRef.current;
    document.body.addEventListener("click", handleClick);

    return () => document.body.removeEventListener("click", handleClick);

    function handleClick({ target }) {
      if (!button.contains(target)) {
        setStatus(DropdownState.CLOSING);
      }
    }
  }, [status]);

  return (
    <>
      <IconButton
        variant="cancelPadding"
        className={merge(className, s.button)}
        src={icon}
        alt={alt}
        title={title}
        onClick={handleDropdownClick}
        ref={buttonRef}
      />
      {isVisible &&
        createPortal(
          <Surface
            className={merge(
              s.content,
              status === DropdownState.CLOSING && s.closing,
            )}
            onAnimationEnd={handleAnimationEnd}
            ref={contentRef}
          >
            {children}
          </Surface>,
          document.body,
        )}
    </>
  );

  function handleDropdownClick() {
    setStatus((prev) =>
      prev === DropdownState.OPEN ? DropdownState.CLOSING : DropdownState.OPEN,
    );
  }

  function handleAnimationEnd(e) {
    if (e.target === e.currentTarget && status === DropdownState.CLOSING) {
      setStatus(DropdownState.CLOSED);
    }
  }
}
