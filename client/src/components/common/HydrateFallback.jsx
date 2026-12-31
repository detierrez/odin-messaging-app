import s from "./HydrateFallback.module.css";

export default function HydrateFallback() {
  return (
    <div className={s.fallback} role="status" aria-label="Loading">
      <span className={s.spinner} aria-hidden="true" />
    </div>
  );
}
