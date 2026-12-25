import { useState } from "react";
import { Form } from "react-router";
import { github, visibility, visibilityOff } from "@lib/icons";
import { HERO_IMAGE, LOGO } from "@lib/images";
import { Input } from "@components/common";
import s from "./Login.module.css";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordShown, setIsPasswordShown] = useState(false);

  return (
    <div className={s.login}>
      <div className={s.left}>
        <img className={s.logo} src={LOGO} alt="" />
        <p className={s.heroText}>Spark a connection without missing a beat.</p>
        <div className={s.imageWrapper}>
          <img className={s.heroImage} src={HERO_IMAGE} alt="" />
        </div>
      </div>
      <div className={s.right}>
        <p className={s.cta}>Login to Odinbox</p>

        <Form method="post" action="/login" className={s.form}>
          <Input
            type="text"
            className={s.username}
            name="username"
            placeholder="Username"
            value={username}
            onChange={handleUsernameChange}
          />
          <Input
            type={isPasswordShown ? "text" : "password"}
            className={s.password}
            name="password"
            placeholder="Password"
            value={password}
            onChange={handlePasswordChange}
            buttonIcon={isPasswordShown ? visibilityOff : visibility}
            onIconClick={handlePasswordVisibilityClick}
          />
          <button type="submit" className={s.submit}>
            Login
          </button>
        </Form>

        <a className={s.signup} href="">
          Sign up
        </a>

        <a className={s.brand} href="">
          <img className={s.brandIcon} src={github} alt="" />{" "}
          <span className={s.brandName}>detierrez</span>
        </a>
      </div>
    </div>
  );

  function handleUsernameChange(e) {
    setUsername(e.target.value);
  }

  function handlePasswordChange(e) {
    setPassword(e.target.value);
  }

  function handlePasswordVisibilityClick() {
    setIsPasswordShown((b) => !b);
  }
}
