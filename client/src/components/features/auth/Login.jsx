import { useState } from "react";
import { Link, useFetcher, useSearchParams } from "react-router";
import { visibility, visibilityOff } from "@lib/icons";
import { merge } from "@utils";
import { Input } from "@components/common";
import s from "./Auth.module.css";

function formatErrorMessage(msg) {
  if (!msg) return "";
  return msg[0].toUpperCase() + msg.slice(1);
}

const REGISTRATION_SUCCESS_MESSAGE =
  "Account created! Enter your password to log in.";
const NOTICE_STATE = {
  NONE: "none",
  OPEN: "open",
  DISMISSED: "dismissed",
};

export default function Login({ tab: _tab, className, ...props }) {
  const fetcher = useFetcher();
  const [searchParams] = useSearchParams();

  const actionData = fetcher.data;
  const isSubmitting = fetcher.state === "submitting";

  const [username, setUsername] = useState(
    () => searchParams.get("username") ?? "",
  );
  const [password, setPassword] = useState("");
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [registrationNotice, setRegistrationNotice] = useState(() =>
    searchParams.get("registered") === "1"
      ? NOTICE_STATE.OPEN
      : NOTICE_STATE.NONE,
  );
  const [dismissed, setDismissed] = useState({
    action: null,
    username: false,
    password: false,
    form: false,
  });

  const errors = actionData?.body?.errors ?? [];
  const isCurrentAction = dismissed.action === actionData;

  const usernameErrorText = errors.find(
    (err) => err.field === "username",
  )?.message;
  const passwordFieldError = errors.find(
    (err) => err.field === "password",
  )?.message;
  const formErrorText = errors
    .filter((err) => !err.field)
    .map((err) => err.message ?? err.reason)
    .filter(Boolean)
    .join(" ");

  const hasUsernameError =
    Boolean(usernameErrorText) && !(isCurrentAction && dismissed.username);
  const hasFormError =
    Boolean(formErrorText) && !(isCurrentAction && dismissed.form);
  const hasPasswordSlotError =
    hasFormError ||
    (Boolean(passwordFieldError) && !(isCurrentAction && dismissed.password));
  const passwordSlotErrorText = passwordFieldError || formErrorText;

  const hasSuccessMessage =
    registrationNotice === NOTICE_STATE.OPEN && !passwordSlotErrorText;
  const isPasswordNoticeOpen = hasPasswordSlotError || hasSuccessMessage;
  const isShowingSuccessStyle = !passwordSlotErrorText;
  const passwordSlotText = passwordSlotErrorText
    ? formatErrorMessage(passwordSlotErrorText)
    : registrationNotice !== NOTICE_STATE.NONE
      ? REGISTRATION_SUCCESS_MESSAGE
      : "";

  const isSubmitDisabled = isSubmitting || !username.trim() || !password;

  return (
    <div className={merge(className, s.tabPane)} {...props}>
      <div className={s.formCard}>
        <header className={s.header}>
          <h1 className={s.title}>Welcome back</h1>
          <p className={s.subtitle}>
            Log in to your Odinbox account to continue.
          </p>
        </header>

        <fetcher.Form
          method="post"
          action="/login"
          className={s.form}
          noValidate
          onSubmit={handleFormSubmit}
        >
          <div className={s.fieldGroup}>
            <label className={s.label} htmlFor="login-username">
              Username
            </label>
            <Input
              id="login-username"
              type="text"
              className={merge(s.inputField, hasUsernameError && s.inputError)}
              name="username"
              placeholder="Enter your username"
              autoComplete="username"
              required
              disabled={isSubmitting}
              value={username}
              onChange={handleUsernameChange}
              aria-invalid={hasUsernameError}
              aria-describedby={
                hasUsernameError ? "login-username-error" : undefined
              }
            />
            <div
              className={merge(
                s.errorCollapse,
                hasUsernameError && s.errorOpen,
              )}
              aria-hidden={!hasUsernameError}
            >
              <div className={s.errorInner}>
                <p
                  id={hasUsernameError ? "login-username-error" : undefined}
                  className={s.fieldError}
                >
                  {formatErrorMessage(usernameErrorText)}
                </p>
              </div>
            </div>
          </div>

          <div className={s.fieldGroup}>
            <label className={s.label} htmlFor="login-password">
              Password
            </label>
            <Input
              id="login-password"
              type={isPasswordShown ? "text" : "password"}
              className={merge(
                s.inputField,
                hasPasswordSlotError && s.inputError,
              )}
              name="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              disabled={isSubmitting}
              value={password}
              onChange={handlePasswordChange}
              alwaysShowButton
              buttonIcon={isPasswordShown ? visibilityOff : visibility}
              buttonAlt={isPasswordShown ? "Hide password" : "Show password"}
              onIconClick={handlePasswordVisibilityClick}
              aria-invalid={hasPasswordSlotError}
              aria-describedby={
                isPasswordNoticeOpen ? "login-password-notice" : undefined
              }
            />
            <div
              className={merge(
                s.errorCollapse,
                isPasswordNoticeOpen && s.errorOpen,
              )}
              aria-hidden={!isPasswordNoticeOpen}
            >
              <div className={s.errorInner}>
                <p
                  id={
                    isPasswordNoticeOpen ? "login-password-notice" : undefined
                  }
                  className={
                    isShowingSuccessStyle ? s.successText : s.fieldError
                  }
                  role={
                    hasFormError
                      ? "alert"
                      : hasSuccessMessage
                        ? "status"
                        : undefined
                  }
                >
                  {passwordSlotText}
                </p>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className={s.submit}
            disabled={isSubmitDisabled}
          >
            {isSubmitting ? (
              <>
                <span className={s.spinner} aria-hidden="true" />
                <span>Logging in...</span>
              </>
            ) : (
              "Log in"
            )}
          </button>
        </fetcher.Form>

        <p className={s.switchPrompt}>
          Don&apos;t have an account?{" "}
          <Link className={s.switchLink} to="/signup">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );

  function dismissError(field) {
    setDismissed((prev) =>
      prev.action === actionData
        ? { ...prev, [field]: true, form: true }
        : {
            action: actionData,
            username: field === "username",
            password: field === "password",
            form: true,
          },
    );
  }

  function dismissRegistrationNotice() {
    setRegistrationNotice((prev) =>
      prev === NOTICE_STATE.OPEN ? NOTICE_STATE.DISMISSED : prev,
    );
  }

  function handleFormSubmit() {
    dismissRegistrationNotice();
  }

  function handleUsernameChange(e) {
    setUsername(e.target.value);
    dismissRegistrationNotice();
    dismissError("username");
  }

  function handlePasswordChange(e) {
    setPassword(e.target.value);
    dismissError("password");
  }

  function handlePasswordVisibilityClick() {
    setIsPasswordShown((shown) => !shown);
  }
}
