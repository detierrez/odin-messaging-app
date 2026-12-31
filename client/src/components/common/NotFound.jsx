import { Link } from "react-router";
import s from "./NotFound.module.css";

export default function NotFound() {
  return (
    <main className={s.page}>
      <div className={s.card}>
        <span className={s.code}>404</span>
        <h1 className={s.title}>Page not found</h1>
        <p className={s.message}>
          The page you&apos;re looking for doesn&apos;t exist or may have been
          moved.
        </p>
        <Link className={s.homeLink} to="/">
          Back to home
        </Link>
      </div>
    </main>
  );
}
