import { useState } from "react";
import { Link, useFetcher } from "react-router";
import { visibility, visibilityOff } from "@lib/icons";
import { merge } from "@utils";
import { Input } from "@components/common";
import s from "./Auth.module.css";

function formatErrorMessage(msg) {
  if (!msg) return "";
  return msg[0].toUpperCase() + msg.slice(1);
}

export default function Signup({ tab: _tab, className, ...props }) {
  const fetcher = useFetcher();
  const actionData = fetcher.data;
  const isSubmitting = fetcher.state === "submitting";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [isConfirmPasswordShown, setIsConfirmPasswordShown] = useState(false);
  const [dismissed, setDismissed] = useState({
    action: null,
    username: false,
    password: false,
    confirmPassword: false,
    form: false,
  });

  const errors = actionData?.body?.errors ?? [];
  const isCurrentAction = dismissed.action === actionData;

  const usernameErrorText = errors.find(
    (err) => err.field === "username",
  )?.message;
  const passwordErrorText = errors.find(
    (err) => err.field === "password",
  )?.message;
  const confirmPasswordError = errors.find(
    (err) => err.field === "confirmPassword",
  )?.message;
  const formErrorText = errors
    .filter((err) => !err.field)
    .map((err) => err.message ?? err.reason)
    .filter(Boolean)
    .join(" ");

  const hasUsernameError =
    Boolean(usernameErrorText) && !(isCurrentAction && dismissed.username);
  const hasPasswordError =
    Boolean(passwordErrorText) && !(isCurrentAction && dismissed.password);
  const hasFormError =
    Boolean(formErrorText) && !(isCurrentAction && dismissed.form);
  const hasConfirmSlotError =
    hasFormError ||
    (Boolean(confirmPasswordError) &&
      !(isCurrentAction && dismissed.confirmPassword));
  const confirmSlotText = confirmPasswordError || formErrorText;

  const isSubmitDisabled =
    isSubmitting || !username.trim() || !password || !confirmPassword;

  return (
    <div className={merge(className, s.tabPane)} {...props}>
      <div className={s.formCard}>
        <header className={s.header}>
          <h1 className={s.title}>Create an account</h1>
          <p className={s.subtitle}>
            Sign up for Odinbox to start chatting in real time.
          </p>
        </header>

        <fetcher.Form
          method="post"
          action="/signup"
          className={s.form}
          noValidate
        >
          <div className={s.fieldGroup}>
            <label className={s.label} htmlFor="signup-username">
              Username
            </label>
            <Input
              id="signup-username"
              type="text"
              className={merge(s.inputField, hasUsernameError && s.inputError)}
              name="username"
              placeholder="Choose a username"
              autoComplete="username"
              required
              disabled={isSubmitting}
              value={username}
              onChange={handleUsernameChange}
              aria-invalid={hasUsernameError}
              aria-describedby={
                hasUsernameError ? "signup-username-error" : undefined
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
                  id={hasUsernameError ? "signup-username-error" : undefined}
                  className={s.fieldError}
                >
                  {formatErrorMessage(usernameErrorText)}
                </p>
              </div>
            </div>
          </div>

          <div className={s.fieldGroup}>
            <label className={s.label} htmlFor="signup-password">
              Password
            </label>
            <Input
              id="signup-password"
              type={isPasswordShown ? "text" : "password"}
              className={merge(s.inputField, hasPasswordError && s.inputError)}
              name="password"
              placeholder="Create a password (8+ characters)"
              autoComplete="new-password"
              required
              disabled={isSubmitting}
              value={password}
              onChange={handlePasswordChange}
              alwaysShowButton
              buttonIcon={isPasswordShown ? visibilityOff : visibility}
              buttonAlt={isPasswordShown ? "Hide password" : "Show password"}
              onIconClick={handlePasswordVisibilityClick}
              aria-invalid={hasPasswordError}
              aria-describedby={
                hasPasswordError ? "signup-password-error" : undefined
              }
            />
            <div
              className={merge(
                s.errorCollapse,
                hasPasswordError && s.errorOpen,
              )}
              aria-hidden={!hasPasswordError}
            >
              <div className={s.errorInner}>
                <p
                  id={hasPasswordError ? "signup-password-error" : undefined}
                  className={s.fieldError}
                >
                  {formatErrorMessage(passwordErrorText)}
                </p>
              </div>
            </div>
          </div>

          <div className={s.fieldGroup}>
            <label className={s.label} htmlFor="signup-confirm-password">
              Confirm password
            </label>
            <Input
              id="signup-confirm-password"
              type={isConfirmPasswordShown ? "text" : "password"}
              className={merge(
                s.inputField,
                hasConfirmSlotError && s.inputError,
              )}
              name="confirmPassword"
              placeholder="Re-enter your password"
              autoComplete="new-password"
              required
              disabled={isSubmitting}
              value={confirmPassword}
              onChange={handleConfirmPasswordChange}
              alwaysShowButton
              buttonIcon={isConfirmPasswordShown ? visibilityOff : visibility}
              buttonAlt={
                isConfirmPasswordShown ? "Hide password" : "Show password"
              }
              onIconClick={handleConfirmVisibilityClick}
              aria-invalid={hasConfirmSlotError}
              aria-describedby={
                hasConfirmSlotError ? "signup-confirm-error" : undefined
              }
            />
            <div
              className={merge(
                s.errorCollapse,
                hasConfirmSlotError && s.errorOpen,
              )}
              aria-hidden={!hasConfirmSlotError}
            >
              <div className={s.errorInner}>
                <p
                  id={hasConfirmSlotError ? "signup-confirm-error" : undefined}
                  className={s.fieldError}
                  role={hasFormError ? "alert" : undefined}
                >
                  {formatErrorMessage(confirmSlotText)}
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
                <span>Creating account...</span>
              </>
            ) : (
              "Sign up"
            )}
          </button>
        </fetcher.Form>

        <p className={s.switchPrompt}>
          Already have an account?{" "}
          <Link className={s.switchLink} to="/login">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );

  function dismissError(field) {
    const dismissConfirm =
      field === "password" || field === "confirmPassword";
    setDismissed((prev) =>
      prev.action === actionData
        ? {
            ...prev,
            [field]: true,
            ...(dismissConfirm && { confirmPassword: true }),
            form: true,
          }
        : {
            action: actionData,
            username: field === "username",
            password: field === "password",
            confirmPassword: dismissConfirm,
            form: true,
          },
    );
  }

  function handleUsernameChange(e) {
    setUsername(e.target.value);
    dismissError("username");
  }

  function handlePasswordChange(e) {
    setPassword(e.target.value);
    dismissError("password");
  }

  function handleConfirmPasswordChange(e) {
    setConfirmPassword(e.target.value);
    dismissError("confirmPassword");
  }

  function handlePasswordVisibilityClick() {
    setIsPasswordShown((shown) => !shown);
  }

  function handleConfirmVisibilityClick() {
    setIsConfirmPasswordShown((shown) => !shown);
  }
}
