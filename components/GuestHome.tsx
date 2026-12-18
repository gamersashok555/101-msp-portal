import Link from "next/link";
import styles from "./GuestHome.module.css";

export default function GuestHome({ notice }: { notice?: string } = {}) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="101-й МСП — главная страница">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/emblem.png" alt="" width={48} height={48} />
          <span><strong>101-й МСП</strong><small>Информационный портал</small></span>
        </Link>
        <Link className={styles.login} href="/login" prefetch={false}>Войти</Link>
      </header>
      <div className={styles.content}>
        <section className={styles.hero} aria-labelledby="guest-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/emblem.png" alt="" className={styles.emblem} width={110} height={110} />
          <p className={styles.eyebrow}>MST · Афганистан RP</p>
          <h1 id="guest-title">101-й гвардейский<br />мотострелковый полк</h1>
          <p>Официальный информационный портал игрового подразделения. Для работы с личным составом, учебной частью и документооборотом необходим персональный доступ.</p>
        </section>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        <section className={styles.info} aria-labelledby="access-title">
          <h2 id="access-title">Гостевой доступ</h2>
          <p>Вы можете открыть публичную часть портала без учётной записи. Служебные сведения и внутренние разделы доступны только авторизованным участникам полка.</p>
        </section>
      </div>
      <footer className={styles.footer}>101-й МСП · Игровой проект «Афганистан RP»</footer>
    </main>
  );
}
