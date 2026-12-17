"use client";

import { useEffect, useRef } from "react";

// One canvas for snowfall and falling fragments; no pointer interception.
export default function NewYearTheme() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let w = 0, h = 0, frame = 0, last = 0;
    const interval = 1000 / 30;
    type Particle = { x: number; y: number; r: number; vx: number; vy: number; a: number; life: number };
    let flakes: Particle[] = [], debris: Particle[] = [];
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = Array.from({ length: Math.min(95, Math.max(28, Math.round(w / 18))) }, () => ({ x: Math.random()*w, y: Math.random()*h, r: .7+Math.random()*1.7, vx: Math.random()*14-7, vy: 18+Math.random()*42, a: .2+Math.random()*.45, life: 0 }));
    };
    const burst = (event: Event) => {
      const {x,y} = (event as CustomEvent<{x:number;y:number}>).detail;
      for(let i=0;i<5;i++) debris.push({x,y,r:1+Math.random()*2.5,vx:Math.random()*65-32,vy:12+Math.random()*35,a:.9,life:1.1+Math.random()*.5});
      if(debris.length>220) debris=debris.slice(-220);
    };
    const draw = (now: number) => {
      frame = 0;
      if (document.hidden) return;
      if (last && now - last < interval - 1) { frame = requestAnimationFrame(draw); return; }
      const dt = Math.min(.08, (now-(last||now))/1000); last=now;
      ctx.clearRect(0,0,w,h);
      {
        for(const p of flakes) {
          p.y+=p.vy*dt; p.x+=(p.vx+Math.sin(now/1100+p.y/80)*10)*dt;
          if(p.y>h+5){p.y=-5;p.x=Math.random()*w;} if(p.x< -5)p.x=w+5; if(p.x>w+5)p.x=-5;
          ctx.fillStyle=`rgba(240,248,255,${p.a})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();
        }
        debris=debris.filter(p=>p.life>0&&p.y<h+10);
        for(const p of debris){p.life-=dt;p.vy+=220*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;ctx.fillStyle=`rgba(235,245,252,${Math.max(0,Math.min(p.a,p.life*2))})`;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*.72,p.y/18,0,Math.PI*2);ctx.fill();}
      }
      frame=requestAnimationFrame(draw);
    };
    const visibility = () => {
      cancelAnimationFrame(frame); frame = 0; last = 0;
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };
    resize(); visibility();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("resize",resize);window.addEventListener("portal-snow-burst",burst);
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",visibility);window.removeEventListener("resize",resize);window.removeEventListener("portal-snow-burst",burst);};
  },[]);
  return <canvas ref={canvas} className="portal-snowfall" aria-hidden="true" />;
}

// Continuous silhouette, locally eroded using a smoothly interpolated profile.
export function SnowCap() {
  const ref = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const depth = useRef(Array<number>(61).fill(0));
  const touched = useRef(Array<number>(61).fill(-Infinity));
  const previous = useRef<number | null>(null);
  const wake = useRef<() => void>(() => {});
  useEffect(()=>{
    let frame=0, timer: ReturnType<typeof setTimeout> | undefined;
    let last=0;
    const bottom=Array.from({length:61},(_,i)=>[i*4,16+1.1*Math.sin(i*.38)+.6*Math.sin(i*.81)]);
    const curve=(points:number[][])=>points.slice(1).map((p,i)=>{const a=points[i];const mid=(a[0]+p[0])/2;return `C${mid},${a[1]} ${mid},${p[1]} ${p[0]},${p[1]}`;}).join(" ");
    const rev=bottom.slice().reverse();
    const tail=`L${rev[0].join(",")} ${curve(rev)} Z`;
    const base=bottom.map((_,i)=>5+1.6*Math.sin(i*.29)+.85*Math.sin(i*.73)+3*Math.exp(-i/2)+3*Math.exp(-(60-i)/2));
    const schedule=()=>{if(!document.hidden&&!frame)frame=requestAnimationFrame(tick);};
    const tick=(now:number)=>{
      frame=0;
      if(document.hidden)return;
      const dt=Math.min(.05,(now-(last||now))/1000);last=now;
      let next=Infinity, recovering=false;
      const top=depth.current.map((v,i)=>{
        if(v>0){
          const wait=20000-(now-touched.current[i]);
          if(wait<=0){depth.current[i]=Math.max(0,v-dt*1.1);recovering ||= depth.current[i]>0;}
          else next=Math.min(next,wait);
        }
        return [i*4,base[i]+(16-base[i])*depth.current[i]];
      });
      ref.current?.setAttribute("d",`M${top[0].join(",")} ${curve(top)} ${tail}`);
      if(recovering)schedule();
      else {last=0;if(Number.isFinite(next))timer=setTimeout(()=>{timer=undefined;schedule();},Math.max(1,next));}
    };
    const restart=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}schedule();};
    const visibility=()=>{cancelAnimationFrame(frame);frame=0;last=0;if(timer!==undefined){clearTimeout(timer);timer=undefined;}if(!document.hidden)schedule();};
    wake.current=restart;
    document.addEventListener("visibilitychange",visibility);
    schedule();
    return()=>{cancelAnimationFrame(frame);if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visibility);wake.current=()=>{};};
  },[]);
  function shed(clientX:number){
    const r=svgRef.current?.getBoundingClientRect();if(!r||!r.width)return;
    const pos=Math.max(0,Math.min(60,(clientX-r.left)/r.width*60));
    const start=previous.current??pos;previous.current=pos;
    let changed=false;
    for(let i=0;i<=60;i++){
      const distance=Math.max(Math.min(start,pos)-i,i-Math.max(start,pos),0);
      if(distance>3.5)continue;
      const target=Math.max(0,1-distance/3.5);
      if(target>depth.current[i]+.08){depth.current[i]=target;touched.current[i]=performance.now();changed=true;}
    }
    if(changed){wake.current();window.dispatchEvent(new CustomEvent("portal-snow-burst",{detail:{x:clientX,y:r.top+10}}));}
  }
  return <svg ref={svgRef} className="portal-snowcap" viewBox="0 0 240 22" preserveAspectRatio="none" aria-hidden="true" onPointerEnter={e=>shed(e.clientX)} onPointerMove={e=>shed(e.clientX)} onPointerLeave={()=>{previous.current=null;}} onPointerDown={e=>shed(e.clientX)}><path ref={ref} fill="currentColor" d="M0 8 Q30 2 60 5 T120 5 T180 5 T240 8 L240 16 Q210 19 180 16 T120 16 T60 16 T0 16Z" /></svg>;
}
