import { useState } from "react";
import { Form, useActionData, useNavigation } from "react-router";
import { github, visibility, visibilityOff } from "@lib/icons";
import { HERO_IMAGE, LOGO } from "@lib/images";
import { merge } from "@utils";
import { Input, Surface } from "@components/common";
import s from "./Login.module.css";

function formatErrorMessage(msg) {
  if (!msg) return "";
  return msg[0].toUpperCase() + msg.slice(1);
}

export default function Login() {
  const actionData = useActionData();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordShown, setIsPasswordShown] = useState(false);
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
  const passwordSlotText = passwordFieldError || formErrorText;

  const isSubmitDisabled = isSubmitting || !username.trim() || !password;

  return (
    <Surface className={s.login}>
      <section className={s.heroPanel} aria-label="Odinbox overview">
        <div className={s.brandHeader}>
          <img className={s.logo} src={LOGO} alt="Odinbox logo" />
          <span className={s.wordmark}>Odinbox</span>
        </div>

        <div className={s.heroContent}>
          <div className={s.heroCopy}>
            <h2 className={s.heroTitle}>
              Spark a connection without missing a beat.
            </h2>
            <p className={s.heroSubtitle}>
              Real-time direct messages and group spaces built to keep every
              conversation flowing.
            </p>
          </div>

          <div className={s.imageWrapper}>
            <img
              className={s.heroImage}
              src={HERO_IMAGE}
              alt="People connecting through Odinbox messaging"
            />
          </div>
        </div>
      </section>

      <Surface className={s.authPanel}>
        <div className={s.authContainer}>
          <div className={s.mobileBrand}>
            <div className={s.brandHeader}>
              <img className={s.logo} src={LOGO} alt="Odinbox logo" />
              <span className={s.wordmark}>Odinbox</span>
            </div>
            <p className={s.mobileTagline}>
              Spark a connection without missing a beat.
            </p>
          </div>

          <header className={s.header}>
            <h1 className={s.title}>Welcome back</h1>
            <p className={s.subtitle}>
              Log in to your Odinbox account to continue.
            </p>
          </header>

          <Form method="post" action="/login" className={s.form} noValidate>
            <div className={s.fieldGroup}>
              <label className={s.label} htmlFor="login-username">
                Username
              </label>
              <Input
                id="login-username"
                type="text"
                className={merge(
                  s.inputField,
                  hasUsernameError && s.inputError,
                )}
                name="username"
                placeholder="Enter your username"
                autoComplete="username"
                autoFocus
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
                  hasPasswordSlotError ? "login-password-error" : undefined
                }
              />
              <div
                className={merge(
                  s.errorCollapse,
                  hasPasswordSlotError && s.errorOpen,
                )}
                aria-hidden={!hasPasswordSlotError}
              >
                <div className={s.errorInner}>
                  <p
                    id={
                      hasPasswordSlotError ? "login-password-error" : undefined
                    }
                    className={s.fieldError}
                    role={hasFormError ? "alert" : undefined}
                  >
                    {formatErrorMessage(passwordSlotText)}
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
          </Form>

          <p className={s.signupPrompt}>
            Don&apos;t have an account?{" "}
            <span
              className={s.signupLink}
              aria-disabled="true"
              title="Sign up coming soon"
            >
              Sign up
            </span>
          </p>
        </div>

        <footer className={s.footer}>
          <a
            className={s.brand}
            href="https://github.com/detierrez"
            target="_blank"
            rel="noreferrer"
          >
            <img className={s.brandIcon} src={github} alt="" />
            <span className={s.brandName}>detierrez</span>
          </a>
        </footer>
      </Surface>
    </Surface>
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

  function handleUsernameChange(e) {
    setUsername(e.target.value);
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
