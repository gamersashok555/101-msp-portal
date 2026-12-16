import {declineName,declineRank,positionGen,type Case} from './declension';
type Person={id:string;full_name:string;rank?:string;position?:string};
type Ref={id:string|number;name:string;unit?:string};
type Item={personnel_id:string;rank_id?:string;position_id?:string};
type Data={personnel:Item[];report_ids:string[];target_order_id:string;cancellation_reason:string};
type Catalog={personnel:Person[];ranks:Ref[];positions:Ref[];reports:{id:string;report_number:string;title:string}[]};
const titles:Record<string,string>={enlistment:'О зачислении в списки личного состава полка',appointment:'О назначении на воинскую должность',transfer:'О переводе военнослужащих',promotion:'О присвоении воинского звания',relief:'Об освобождении от занимаемой должности',dismissal:'Об увольнении с военной службы',leave:'О предоставлении отпуска',kmb_enrollment:'О зачислении на курс молодого бойца',kmb_graduation:'Об окончании курса молодого бойца',kmb_expulsion:'Об отчислении с курса молодого бойца',cancellation:'Об отмене ранее изданного приказа',general:'По основной деятельности полка',free_form:''};
export function orderTemplate(code:string,data:Data,catalog:Catalog,targets:{id:string;order_number:string;title:string;order_date?:string}[]){
 const items=data.personnel.length?data.personnel:[{personnel_id:''} as Item];
 const lines=items.map(p=>{const person=catalog.personnel.find(x=>x.id===p.personnel_id);const who=(c:Case)=>person?[person.rank&&declineRank(person.rank,c),declineName(person.full_name,c)].filter(Boolean).join(' '):'[военнослужащий]';const pos=catalog.positions.find(x=>String(x.id)===p.position_id);const job=pos?positionGen(pos.name):'[должность]';const rank=catalog.ranks.find(x=>String(x.id)===p.rank_id)?.name.toLowerCase()||'[звание]';switch(code){
 case 'enlistment':return `Зачислить ${who('acc')} в списки личного состава полка, установить воинское звание «${rank}» и назначить на должность ${job}.`;
 case 'appointment':return `Назначить ${who('acc')} на должность ${job}.`;
 case 'transfer':return `Перевести ${who('acc')} в подразделение «${pos?.unit||'[подразделение]'}» с назначением на должность ${job}.`;
 case 'promotion':return `Присвоить ${who('dat')} воинское звание «${rank}».`;
 case 'relief':return `Освободить ${who('acc')} от должности ${person?.position?positionGen(person.position):'[занимаемая должность]'}.`;
 case 'dismissal':return `Уволить ${who('acc')} с военной службы и исключить из списков личного состава полка.`;
 case 'leave':return `Предоставить ${who('dat')} отпуск с [дата начала] по [дата окончания].`;
 case 'kmb_enrollment':return `Зачислить ${who('acc')} на курс молодого бойца.`;
 case 'kmb_graduation':return `Оформить выпуск с курса молодого бойца: ${who('gen')}.`;
 case 'kmb_expulsion':return `Отчислить ${who('acc')} с курса молодого бойца. Причина: [указать причину].`;
 default:return '';}});
 const target=targets.find(x=>x.id===data.target_order_id);
 const body=code==='cancellation'?`Отменить приказ № ${target?.order_number||'[номер]'}${target?.order_date?' от '+target.order_date:''} в связи со следующим обстоятельством: ${data.cancellation_reason||'[причина отмены]'}.`:code==='general'?'[Указать распоряжение].':code==='free_form'||!code?'':lines.map((s,i)=>`${i+1}. ${s}`).join('\n\n');
 const reports=catalog.reports.filter(r=>data.report_ids.includes(r.id));
 return {title:titles[code]||'',content:body?`ПРИКАЗЫВАЮ:\n\n${body}\n\nКонтроль за исполнением настоящего приказа оставляю за собой.`:'',basis:reports.map(r=>`Рапорт № ${r.report_number} — ${r.title}`).join('; ')};
}
