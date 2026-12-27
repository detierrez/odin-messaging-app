import { useLocation } from "react-router";
import { github } from "@lib/icons";
import { HERO_IMAGE, LOGO } from "@lib/images";
import { SlidingTabs, Surface } from "@components/common";
import Login from "./Login";
import Signup from "./Signup";
import s from "./Auth.module.css";

export default function Auth() {
  const { pathname } = useLocation();
  const activeTab = pathname === "/signup" ? "signup" : "login";

  return (
    <Surface className={s.authLayout}>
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
        <div className={s.authBody}>
          <div className={s.mobileBrand}>
            <div className={s.brandHeader}>
              <img className={s.logo} src={LOGO} alt="Odinbox logo" />
              <span className={s.wordmark}>Odinbox</span>
            </div>
            <p className={s.mobileTagline}>
              Spark a connection without missing a beat.
            </p>
          </div>

          <SlidingTabs autoHeight tab={activeTab} className={s.tabsViewport}>
            <Login tab="login" />
            <Signup tab="signup" />
          </SlidingTabs>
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
}
