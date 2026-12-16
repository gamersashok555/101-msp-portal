"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import styles from "../login/login.module.css";

import Turnstile from "../login/Turnstile";

export default function RegisterPage() {
  const router = useRouter();
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [form,setForm] = useState({surname:"",name:"",patronymic:"",email:"",password:"",confirm:""});
  const [visible,setVisible] = useState(false);
  const [loading,setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error,setError] = useState("");
  const [success,setSuccess] = useState(false);
  const fields = [
    {key:"surname",label:"Фамилия",type:"text",auto:"family-name"},
    {key:"name",label:"Имя",type:"text",auto:"given-name"},
    {key:"patronymic",label:"Отчество (при наличии)",type:"text",auto:"additional-name"},
    {key:"email",label:"Электронная почта",type:"email",auto:"email"},
    {key:"password",label:"Пароль",type:"password",auto:"new-password"},
    {key:"confirm",label:"Подтверждение пароля",type:"password",auto:"new-password"}
  ] as const;
  async function register(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(loading || redirecting || success) return;
    setError("");
    const names = [form.surname.trim(),form.name.trim(),form.patronymic.trim()];
    const validName = /^[\p{L}][\p{L}'-]*$/u;
    const fullName = names.filter(Boolean).join(" ");
    if(!validName.test(names[0]) || !validName.test(names[1]) || (names[2] && !validName.test(names[2])) || fullName.length > 150) {setError("Укажите корректные фамилию, имя и отчество (при наличии).");return;}
    if(form.password.length < 8){setError("Пароль должен содержать не менее 8 символов.");return;}
    if(form.password !== form.confirm){setError("Пароли не совпадают.");return;}
    if (!captchaToken) { setError("Пройдите проверку безопасности."); return; }
    setLoading(true);
    try {
      const {data,error:err} = await supabase.auth.signUp({email:form.email.trim(),password:form.password,options:{data:{full_name:fullName},captchaToken}});
      if(err){setError(err.status===429?"Слишком много попыток. Попробуйте позже.":err.code==="user_already_exists"?"Эта почта уже зарегистрирована.":err.code==="signup_disabled"?"Регистрация пока отключена.":err.code==="weak_password"?"Пароль не соответствует требованиям безопасности.":"Не удалось зарегистрироваться. Проверьте данные или обратитесь к администратору.");return;}
      if(data.session){setRedirecting(true); router.replace("/");router.refresh();return;}
      setSuccess(true);
    } catch {setError("Не удалось подключиться к серверу. Повторите попытку.");}
    finally {setCaptchaToken("");setCaptchaAttempt(n => n + 1);setLoading(false);}
  }
  return <main className={`${styles.screen} ${styles.registerScreen}`}>
    {(loading || redirecting) && <div className="portal-auth-overlay" role="status" aria-live="polite">
      <img src="/images/emblem.png" alt="" />
      <h2>101-й гвардейский МСП</h2>
      <p>{redirecting ? "Открытие портала…" : "Создание учётной записи…"}</p>
      <div className="portal-progress" aria-hidden="true" />
    </div>}
    <header className={styles.brand}>
      <img src="/images/emblem.png" alt="Государственный герб СССР" width={72} height={72}/>
      <p className={styles.eyebrow}>МИНИСТЕРСТВО ОБОРОНЫ СССР</p>
      <h1>101-й гвардейский<br/>мотострелковый полк</h1>
      <p className={styles.subtitle}>Единая информационная система</p>
    </header>
    <section className={`${styles.panel} ${styles.registerPanel}`} aria-labelledby="register-title">
      <h2 id="register-title">Регистрация</h2>
      <p className={styles.hint}>Создание учётной записи</p>
      {success ? <p className={styles.success} role="status">Запрос регистрации обработан. Если требуется подтверждение почты, проверьте входящие письма. Затем войдите в систему.</p> : <form className={styles.form} onSubmit={register}>
        {fields.map(f=><div key={f.key}>
          <label htmlFor={f.key}>{f.label}</label>
          <div className={f.type==="password"?styles.password:undefined}>
            <input id={f.key} name={f.key} type={f.type==="password"&&visible?"text":f.type} autoComplete={f.auto} value={form[f.key]} onChange={e=>setForm(old=>({...old,[f.key]:e.target.value}))} required={f.key!=="patronymic"} minLength={f.type==="password"?8:undefined} maxLength={f.type==="text"?150:undefined} disabled={loading || redirecting}/>
            {f.type==="password"&&<button type="button" className={styles.toggle} onClick={()=>setVisible(v=>!v)} aria-pressed={visible}>{visible?"Скрыть":"Показать"}</button>}
          </div>
        </div>)}
        <Turnstile onToken={setCaptchaToken} attempt={captchaAttempt} />
        {error&&<p className={styles.error} role="alert">{error}</p>}
        <button className={styles.submit} disabled={loading || redirecting || !captchaToken} type="submit">{loading?"Регистрация…":"Зарегистрироваться"}</button>
      </form>}
      <p className={styles.notice}>Уже есть учётная запись? <Link className={styles.link} href="/login">Войти в систему</Link></p>
    </section>
    <footer className={styles.footer}>101-й МСП · MST · Афганистан RP</footer>
  </main>;
}
