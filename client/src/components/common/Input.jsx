import { useState } from "react";
import { merge } from "@utils";
import IconButton from "./IconButton";
import s from "./Input.module.css";

export default function Input({
  className,
  icon,
  buttonIcon,
  buttonAlt = "",
  alwaysShowButton = false,
  value,
  onChange,
  onIconClick,
  ...props
}) {
  const [hasUncontrolledValue, setHasUncontrolledValue] = useState(
    Boolean(props.defaultValue),
  );
  const isControlled = value !== undefined;
  const isButtonShown =
    alwaysShowButton || (isControlled ? Boolean(value) : hasUncontrolledValue);

  return (
    <div className={merge(className, s.container)}>
      {icon && <img className={s.icon} src={icon} alt="" />}
      <input
        type="text"
        className={s.input}
        value={value}
        onChange={handleChange}
        {...props}
      />
      {buttonIcon && (
        <IconButton
          variant="cancelPadding"
          className={merge(s.button, isButtonShown && s.visible)}
          src={buttonIcon}
          alt={buttonAlt}
          onClick={onIconClick}
        />
      )}
    </div>
  );

  function handleChange(e) {
    if (!isControlled) {
      setHasUncontrolledValue(Boolean(e.target.value));
    }
    onChange?.(e);
  }
}
