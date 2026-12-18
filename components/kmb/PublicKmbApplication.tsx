"use client";
import { KMB_ENABLED } from "@/lib/features";
import { useState, type FormEvent } from "react";
import Turnstile from "@/app/login/Turnstile";
import { Badge, Feedback, Field } from "./Common";
import s from "./Kmb.module.css";

type Status = { application_status:"pending"|"approved"|"rejected"; status_label:string; cadet_status:string|null; rejection_reason:string|null; responsible_name:string|null; responsible_discord:string|null };
type SubmitResult = { ok:true; tracking_code:string; status_label:string };
const siteKey = process.env.NEXT_PUBLIC_KMB_TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

async function request<T>(body:Record<string,string>):Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),30000);
  try {
    const response = await fetch("/api/kmb/application",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:controller.signal
    });
    let data: unknown;
    try{data=await response.json();}catch{throw new Error("Сервер не ответил корректно. Проверьте статус заявки или обратитесь в учебную часть.");}
    if(!response.ok || !data || typeof data!=="object" || (data as {ok?:boolean}).ok!==true){
      throw new Error((data as {message?:string})?.message || "Не удалось выполнить запрос.");
    }
    return data as T;
  }catch(e){
    if(controller.signal.aborted)throw new Error("Запрос занял слишком много времени. Если вы отправляли заявку, обратитесь в учебную часть, прежде чем отправлять повторно.");
    throw e instanceof Error?e:new Error("Не удалось подключиться к серверу.");
  }finally{clearTimeout(timer);}
}
function EnabledPublicKmbApplication() {
  const [mode,setMode]=useState<"submit"|"track">("submit");
  const [lastName,setLastName]=useState(""),[firstName,setFirstName]=useState(""),[patronymic,setPatronymic]=useState("");
  const [discord,setDiscord]=useState(""),[steamId64,setSteamId64]=useState(""),[additionalInfo,setAdditionalInfo]=useState("");
  const [trackingCode,setTrackingCode]=useState(""),[ownCode,setOwnCode]=useState("");
  const [status,setStatus]=useState<Status|null>(null);
  const [captcha,setCaptcha]=useState(""),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[copied,setCopied]=useState(false);
  const resetCaptcha=()=>{setCaptcha("");setAttempt(v=>v+1);};
  function switchMode(next:"submit"|"track"){if(next===mode||busy)return;setMode(next);setError("");setStatus(null);resetCaptcha();}
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy||!captcha)return;
    setBusy(true);setError("");setStatus(null);
    try {
      if(mode==="submit"){
        const result=await request<SubmitResult>({mode,captchaToken:captcha,lastName,firstName,patronymic,discord,steamId64,additionalInfo});
        if(!/^[a-f0-9]{64}$/i.test(result.tracking_code))throw new Error("Заявка могла быть принята, но код не получен. Обратитесь в учебную часть.");
        setOwnCode(result.tracking_code);setTrackingCode(result.tracking_code);setCopied(false);
        setLastName("");setFirstName("");setPatronymic("");setDiscord("");setSteamId64("");setAdditionalInfo("");
      }else{
        const result=await request<Status>({mode,captchaToken:captcha,trackingCode:trackingCode.trim()});
        setStatus(result);
      }
    }catch(e){setError(e instanceof Error?e.message:"Не удалось выполнить запрос.");}
    finally{setBusy(false);resetCaptcha();}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(ownCode);setCopied(true);}catch{setCopied(false);setError("Автоматическое копирование недоступно. Выделите код и скопируйте вручную.");}
  }
  return <div className={s.root}>
    <header className={s.heading}><div><h2>Заявка на прохождение КМБ</h2><p>Подача заявки и проверка её статуса без регистрации на портале.</p></div></header>
    <div className={s.tabs}>
      <button type="button" className={s.tab} aria-pressed={mode==="submit"} disabled={busy} onClick={()=>switchMode("submit")}>Подать заявку</button>
      <button type="button" className={s.tab} aria-pressed={mode==="track"} disabled={busy} onClick={()=>switchMode("track")}>Проверить статус</button>
    </div>
    {ownCode && <div className={s.card}>
      <div className={s.cardHeader}><h3>Заявка отправлена</h3></div>
      <p className={s.muted}>Сохраните секретный код. Он нужен для проверки статуса заявки. После закрытия страницы код повторно не выдаётся.</p>
      <Field label="Секретный код"><textarea value={ownCode} readOnly rows={2} spellCheck={false} onFocus={e=>e.currentTarget.select()}/></Field>
      <div className={s.actions}><button type="button" className={s.secondary} onClick={()=>void copy()}>{copied?"Код скопирован":"Скопировать код"}</button><button type="button" className={s.primary} disabled={busy} onClick={()=>switchMode("track")}>Проверить статус</button></div>
      <p className={s.muted}>Не передавайте секретный код посторонним.</p>
    </div>}
    {!(mode==="submit"&&ownCode)&&<form className={s.form} onSubmit={submit}>
      {mode==="submit"?<>
        <div className={s.grid}>
          <Field label="Фамилия (игровая)"><input required maxLength={80} value={lastName} onChange={e=>setLastName(e.target.value)} disabled={busy}/></Field>
          <Field label="Имя (игровое)"><input required maxLength={80} value={firstName} onChange={e=>setFirstName(e.target.value)} disabled={busy}/></Field>
          <Field label="Отчество (игровое)"><input required maxLength={80} value={patronymic} onChange={e=>setPatronymic(e.target.value)} disabled={busy}/></Field>
        </div>
        <Field label="Discord"><input required maxLength={100} placeholder="Имя пользователя в Discord" value={discord} onChange={e=>setDiscord(e.target.value)} disabled={busy}/></Field>
        <Field label="SteamID64"><input required minLength={17} maxLength={17} pattern="[0-9]{17}" inputMode="numeric" placeholder="17 цифр" value={steamId64} onChange={e=>setSteamId64(e.target.value)} disabled={busy}/></Field>
        <Field label="Дополнительная информация (необязательно)"><textarea maxLength={2000} rows={4} value={additionalInfo} onChange={e=>setAdditionalInfo(e.target.value)} disabled={busy}/></Field>
        <p className={s.muted}>Указывайте игровые ФИО. Данные заявки доступны уполномоченным сотрудникам учебной части для организации прохождения КМБ.</p>
      </>:<>
        <Field label="Секретный код заявки"><textarea minLength={64} maxLength={64} rows={2} required spellCheck={false} autoComplete="off" value={trackingCode} onChange={e=>setTrackingCode(e.target.value)} disabled={busy}/></Field>
        <p className={s.muted}>Введите код, полученный при подаче заявки.</p>
      </>}
      <Turnstile key={mode} onToken={setCaptcha} attempt={attempt} action={`kmb_${mode}`} siteKey={siteKey}/>
      <button type="submit" className={s.primary} disabled={busy||!captcha||(mode==="track"&&!/^[a-f0-9]{64}$/i.test(trackingCode.trim()))}>{busy?"Отправка…":mode==="submit"?"Отправить заявку":"Проверить статус"}</button>
    </form>}
    <Feedback error={error}/>
    {status&&<div className={s.card}>
      <div className={s.cardHeader}><h3>Текущий статус</h3><Badge tone={status.application_status==="rejected"?"red":status.cadet_status==="passed"?"green":status.cadet_status==="awaiting_results"?"blue":"gold"}>{status.status_label}</Badge></div>
      {status.rejection_reason&&<div className={s.warn}>Причина отклонения: {status.rejection_reason}</div>}
      {status.responsible_name&&<div><strong>Ответственный:</strong> {status.responsible_name}</div>}
      {status.responsible_discord&&<div><strong>Discord для связи:</strong> {status.responsible_discord}</div>}
      {status.application_status==="approved"&&status.cadet_status!=="passed"&&!status.responsible_discord&&<p className={s.muted}>Контакт ответственного временно недоступен. Обратитесь в учебную часть.</p>}
    </div>}
  </div>;
}

export default function PublicKmbApplication() {
  return KMB_ENABLED ? <EnabledPublicKmbApplication /> : null;
}
