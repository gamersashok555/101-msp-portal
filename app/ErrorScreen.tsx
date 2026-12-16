import styles from "./error-screen.module.css";

type Props = { code: "404" | "500"; onRetry?: () => void; digest?: string };
export default function ErrorScreen({ code, onRetry, digest }: Props) {
  const missing = code === "404";
  return (
    <main className={styles.screen}>
      <section className={styles.panel} aria-labelledby="portal-error-title">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.emblem} src="/emblem.png" alt="Эмблема полка" width={88} height={88} />
        <p className={styles.brand}>101-й МСП · Информационный портал</p>
        <p className={styles.code}>{code}</p>
        <h1 id="portal-error-title" className={styles.heading}>{missing ? "Страница не найдена" : "Произошла ошибка"}</h1>
        <p className={styles.message}>{missing ? "Запрашиваемая страница не существует или была перемещена." : "Не удалось отобразить страницу. Попробуйте ещё раз. Перед повторной отправкой данных убедитесь, что предыдущая операция не была выполнена."}</p>
        <div className={styles.actions}>
          {onRetry && <button type="button" className={styles.primary} onClick={onRetry}>Повторить попытку</button>}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className={onRetry ? styles.secondary : styles.primary} href="/">На главную</a>
        </div>
        {digest && <p className={styles.reference}>Код для поддержки: {digest}</p>}
      </section>
    </main>
  );
}
