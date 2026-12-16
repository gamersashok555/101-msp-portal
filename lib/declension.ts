export type Case = 'nom'|'gen'|'dat'|'acc'|'ins'|'prep';
const cases:Case[]=['nom','gen','dat','acc','ins','prep'];
function word(w:string,c:Case,f=false,surname=false):string {
 if(c==='nom')return w;
 const i=cases.indexOf(c), l=w.toLowerCase();
 const end=(n:number,a:string[])=>w.slice(0,-n)+a[i];
 if(w.includes('-'))return w.split('-').map(x=>word(x,c,f,surname)).join('-');
 if(surname && /(?:ко|енко|их|ых|швили|дзе|янко|о|е|и|у|ю|э)$/.test(l))return w;
 if(surname && f && /[^ая]$/.test(l))return w;
 if(surname && /(?:ов|ев|ин|ын)$/.test(l))return end(1,[w.slice(-1),w.slice(-1)+'а',w.slice(-1)+'у',w.slice(-1)+'а',w.slice(-1)+'ым',w.slice(-1)+'е']);
 if(surname && /(?:ова|ева|ина|ына)$/.test(l))return end(1,['а','ой','ой','у','ой','ой']);
 if(/(?:ский|цкий|ской)$/.test(l))return end(2,[w.slice(-2),'ого','ому','ого','им','ом']);
 if(/ская$|цкая$/.test(l))return end(2,['ая','ой','ой','ую','ой','ой']);
 if(l==='павел')return ['Павел','Павла','Павлу','Павла','Павлом','Павле'][i];
 if(l==='лев')return ['Лев','Льва','Льву','Льва','Львом','Льве'][i];
 if(/ия$/.test(l))return end(1,['я','и','и','ю','ей','и']);
 if(/а$/.test(l))return end(1,['а',/[гкхжчшщ]а$/.test(l)?'и':'ы','е','у','ой','е']);
 if(/я$/.test(l))return end(1,['я','и','е','ю','ей','е']);
 if(/ий$/.test(l))return end(1,['й','я','ю','я','ем','и']);
 if(/й$/.test(l))return end(1,['й','я','ю','я','ем','е']);
 if(/ь$/.test(l))return end(1,f?['ь','и','и','ь','ью','и']:['ь','я','ю','я','ем','е']);
 if(!f && /[бвгджзклмнпрстфхцчшщ]$/.test(l))return w+['','а','у','а',/[жчшщ]$/.test(l)?'ем':'ом','е'][i];
 return w;
}
export function femaleName(name:string){return /(?:овна|евна|ична|инична)\s*$/i.test(name);}
export function declineName(name:string,c:Case){const f=femaleName(name);return name.trim().split(/\s+/).map((w,i)=>word(w,c,f,i===0)).join(' ');}
const rankForms:Record<string,string[]>={рядовой:['рядовой','рядового','рядовому','рядового','рядовым','рядовом'],ефрейтор:['ефрейтор','ефрейтора','ефрейтору','ефрейтора','ефрейтором','ефрейторе'],сержант:['сержант','сержанта','сержанту','сержанта','сержантом','сержанте'],старшина:['старшина','старшины','старшине','старшину','старшиной','старшине'],лейтенант:['лейтенант','лейтенанта','лейтенанту','лейтенанта','лейтенантом','лейтенанте']};
export function declineRank(rank:string,c:Case){const i=cases.indexOf(c);return rank.toLowerCase().split(/\s+/).map(w=>rankForms[w]?.[i]??(/(?:ший|чий)$/.test(w)?w.slice(0,-2)+['ий','его','ему','его','им','ем'][i]:/ый$/.test(w)?w.slice(0,-2)+['ый','ого','ому','ого','ым','ом'][i]:w.split('-').map(x=>word(x,c)).join('-'))).join(' ');}
export function positionGen(s:string){return s.toLowerCase().replace(/^(командир|начальник|заместитель|инструктор|старшина|стрелок|водитель|механик|личный состав)(?=\s|$)/u, x=>({'командир':'командира','начальник':'начальника','заместитель':'заместителя','инструктор':'инструктора','старшина':'старшины','стрелок':'стрелка','водитель':'водителя','механик':'механика','личный состав':'личного состава'}[x]||x));}
