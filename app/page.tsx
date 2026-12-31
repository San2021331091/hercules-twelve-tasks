'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {LEVELS,loadProgress,saveProgress,loadSettings,saveSettings,rankFor,DIFF,type Level,type Progress,type Settings,type Difficulty,emptyProgress,defaultSettings} from '@/lib/levels';
import {startMusic,setMusic} from '@/lib/audio';
import {input,controls,type Hud,type Stats} from '@/components/PhaserGame';
const PhaserGame=dynamic(()=>import('@/components/PhaserGame'),{ssr:false});
type Screen='menu'|'levels'|'intro'|'game';
const fmt=(s:number)=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
const starsFor=(st:Stats)=>1+(st.damageTaken<=35?1:0)+(st.time<=80?1:0);
let rootEl:HTMLDivElement|null=null;
const pressTimers:Record<string,any>={};
function TouchBtn({k,icon,label,cls='',aria}:{k:keyof typeof input;icon:string;label:string;cls?:string;aria:string}){
  const down=(e:any)=>{e.preventDefault();clearTimeout(pressTimers[k]);(input as any)[k]=true;};
  const up=(e:any)=>{e.preventDefault();clearTimeout(pressTimers[k]);
    pressTimers[k]=setTimeout(()=>{(input as any)[k]=false;},170);};
  return <button aria-label={aria} data-touch={k} className={`touch ${cls}`} onContextMenu={e=>e.preventDefault()}
    onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}><span className="touch-icon">{icon}</span><span className="touch-label">{label}</span></button>;
}
const AnimSprite=({sprite,cls=''}:{sprite:string;cls?:string})=>
  <span role="img" aria-label={sprite} className={`anim-sprite ${cls}`}
    style={{backgroundImage:`url(/assets/sprites/${sprite}.png)`}}/>;

export default function Home(){
 const [screen,setScreen]=useState<Screen>('menu');
 const [level,setLevel]=useState<Level>(LEVELS[0]);
 const [prog,setProg]=useState<Progress>(emptyProgress());
 const [hud,setHud]=useState<Hud|null>(null);
 const [result,setResult]=useState<null|{win:boolean;stats:Stats;stars:number}>(null);
 const [paused,setPaused]=useState(false);
 const [settings,setSettings]=useState<Settings>(defaultSettings());
 const [attempt,setAttempt]=useState(0);
 const [isFs,setIsFs]=useState(false);
 const progRef=useRef(prog);progRef.current=prog;
 const muted=settings.muted;

 const enterFullscreen=useCallback(async()=>{
   try{ if(!document.fullscreenElement){
     const el:any=rootEl||document.documentElement;
     try{await (el.requestFullscreen?.()??el.webkitRequestFullscreen?.());}
     catch{await (document.documentElement as any).requestFullscreen?.();}
     try{await (window.screen.orientation as any)?.lock?.('landscape');}catch{}
   }}catch{}
 },[]);
 const toggleFullscreen=useCallback(async()=>{
   try{ if(document.fullscreenElement){await document.exitFullscreen();
       try{(window.screen.orientation as any)?.unlock?.();}catch{}}
     else await enterFullscreen(); }catch{}
 },[enterFullscreen]);
 useEffect(()=>{const on=()=>{setIsFs(!!document.fullscreenElement);
   requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));};
   document.addEventListener('fullscreenchange',on);
   return ()=>document.removeEventListener('fullscreenchange',on);},[]);
 // fullscreen by default on first interaction (browser gesture rule)
 useEffect(()=>{const go=(e:Event)=>{if((e.target as HTMLElement)?.closest?.('[data-fs-btn]'))return;enterFullscreen();};
   window.addEventListener('pointerdown',go,{once:true});
   window.addEventListener('keydown',go,{once:true});
   return ()=>{window.removeEventListener('pointerdown',go);window.removeEventListener('keydown',go);};
 },[enterFullscreen]);

 useEffect(()=>{setProg(loadProgress());
   const st=loadSettings();setSettings(st);controls.muted=st.muted;controls.sfxVol=st.sfx;
   controls.difficulty=st.difficulty;setMusic(st.music,st.muted);
   const q=new URLSearchParams(location.search);
   if(q.get('level')){const l=LEVELS[Math.min(12,Math.max(1,parseInt(q.get('level')!)||1))-1];
     setLevel(l);setScreen(q.get('autostart')?'game':'intro');}
 },[]);
 useEffect(()=>{const go=()=>startMusic();
   window.addEventListener('pointerdown',go,{once:true});
   window.addEventListener('keydown',go,{once:true});
   return ()=>{window.removeEventListener('pointerdown',go);window.removeEventListener('keydown',go);};},[]);
 // keep buttons from stealing Space/Enter during play
 useEffect(()=>{const blur=(e:Event)=>{const b=(e.target as HTMLElement)?.closest?.('button');
   if(b)setTimeout(()=>b.blur(),0);};
   window.addEventListener('click',blur);return ()=>window.removeEventListener('click',blur);},[]);

 const applySettings=useCallback((st:Settings)=>{setSettings(st);saveSettings(st);
   controls.muted=st.muted;controls.sfxVol=st.sfx;controls.difficulty=st.difficulty;setMusic(st.music,st.muted);},[]);
 const start=useCallback((l:Level,skipIntro=false)=>{enterFullscreen();startMusic();
   setLevel(l);setResult(null);setHud(null);setPaused(false);controls.paused=false;
   (Object.keys(input) as (keyof typeof input)[]).forEach(k=>{(input as any)[k]=typeof (input as any)[k]==='number'?0:false;});
   setAttempt(a=>a+1);setScreen(skipIntro?'game':'intro');},[enterFullscreen]);
 const togglePause=useCallback(()=>{if(screen!=='game'||result)return;
   setPaused(p=>{controls.paused=!p;return !p;});},[screen,result]);
 const toggleMute=useCallback(()=>applySettings({...settings,muted:!settings.muted}),[settings,applySettings]);

 useEffect(()=>{
   const map:Record<string,keyof typeof input>={KeyJ:'attack',Space:'attack',KeyK:'heavy',
     ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
     ArrowUp:'jump',KeyW:'jump',ShiftLeft:'dash',ShiftRight:'dash',KeyL:'dash',
     KeyS:'block',ArrowDown:'block',KeyF:'block'};
   const kd=(e:KeyboardEvent)=>{const k=map[e.code];if(!k)return;
     e.preventDefault();
     if(screen!=='game'||e.repeat)return;
     if(k==='attack'||k==='heavy'||k==='jump'||k==='dash'){
       (input as any)[k]=true;clearTimeout(pressTimers[k]);
       pressTimers[k]=setTimeout(()=>{(input as any)[k]=false;},180);
     }else (input as any)[k]=true;};
   const ku=(e:KeyboardEvent)=>{const k=map[e.code];
     if(k&&!['attack','heavy','jump','dash'].includes(k))(input as any)[k]=false;};
   window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
   return ()=>{window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);};
 },[screen]);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{
   if(e.key==='Escape'||e.key.toLowerCase()==='p')togglePause();
   if(e.key.toLowerCase()==='m')toggleMute();
   if(e.key.toLowerCase()==='r'&&screen==='game')start(level,true);
  };window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);},
  [togglePause,toggleMute,screen,level,start]);

 const onHud=useCallback((h:Hud)=>{setHud(h);(window as any).__hud=h;},[]);
 const end=(win:boolean,stats:Stats)=>{
   const stars=win?starsFor(stats):0;
   setResult({win,stats,stars});setPaused(false);controls.paused=false;
   (window as any).__result={win,stats,stars};
   if(win){const p0=progRef.current;
     const p:Progress={...p0,unlocked:Math.max(p0.unlocked,Math.min(12,level.id+1)),
       completed:Array.from(new Set([...p0.completed,level.id])),
       stars:{...p0.stars,[level.id]:Math.max(p0.stars[level.id]||0,stars)},
       scores:{...p0.scores,[level.id]:Math.max(p0.scores[level.id]||0,stats.score)},
       coins:p0.coins+stats.coins,xp:p0.xp+stats.xp};
     setProg(p);saveProgress(p);}};

 const totalStars=Object.values(prog.stars).reduce((a,b)=>a+b,0);
 const php=hud?.php??100,ehp=hud?.ehp??level.enemyHp,ehpMax=hud?.ehpMax??level.enemyHp,stamina=hud?.stamina??100;
 const fsBtn=<button data-fs-btn onClick={toggleFullscreen} className="btn !bg-amber-400">{isFs?'✕ Exit Fullscreen':'⛶ Fullscreen'}</button>;

 return <div ref={el=>{rootEl=el;}} className="game-root">
  {screen==='menu'&&<main className="relative h-full overflow-y-auto">
   <img src="/assets/env/menu.png" className="fixed inset-0 w-full h-full object-cover opacity-55" alt=""/>
   <div className="relative min-h-full flex flex-col items-center justify-center text-center px-4 py-8">
     <AnimSprite sprite="hercules" cls="w-40 h-40 sm:w-52 sm:h-52 drop-shadow-2xl"/>
     <h1 className="text-5xl sm:text-7xl font-black text-amber-300 drop-shadow">HERCULES</h1>
     <p className="tracking-[.4em] mb-6">TWELVE TASKS</p>
     <button data-testid="play" className="btn text-2xl !px-10 !py-4" onClick={()=>start(LEVELS[Math.min(prog.unlocked,12)-1])}>
       ▶ PLAY — Labor {Math.min(prog.unlocked,12)}</button>
     <div className="flex flex-wrap justify-center gap-3 mt-4">
       <button className="btn !bg-white/90" onClick={()=>setScreen('levels')}>🗺 Level Select</button>
       <button className="btn !bg-white/90" onClick={toggleMute}>{muted?'🔇 Sound Off':'🔊 Sound On'}</button>
       {fsBtn}
     </div>
     <p className="mt-4 text-amber-200">Completed {prog.completed.length}/12 · ⭐ {totalStars}/36 · 🪙 {prog.coins} · XP {prog.xp}</p>
     <div className="flex gap-1.5 mt-2">{LEVELS.map(l=><span key={l.id} className={`w-3 h-3 rounded-full border ${prog.completed.includes(l.id)?'bg-amber-400 border-amber-200':l.id<=prog.unlocked?'bg-white/40 border-white/60':'bg-black/40 border-white/25'}`}/>)}</div>
     <div className="mt-6 max-w-xl w-full bg-black/60 backdrop-blur rounded-2xl p-4 text-left">
       <h2 className="font-black text-amber-300 mb-2">⚔ How to play</h2>
       <p>◀ ▶ / A D — move &nbsp;·&nbsp; ⬆ / W — jump (again = double jump)</p>
       <p>⚔ <b>Space / J / click / tap ATK</b> — club combo &nbsp;·&nbsp; 🔥 K — heavy</p>
       <p>💨 Shift — dash dodge &nbsp;·&nbsp; 🛡 S hold — block &nbsp;·&nbsp; ⏸ P — pause</p>
       <p className="text-white/70 mt-2">Watch the enemy flash ❗ — dodge or block, then hit it while it recovers.</p>
       <div className="flex flex-wrap items-center gap-2 mt-3 text-sm"><span>⚔ Difficulty</span>
         {(Object.keys(DIFF) as Difficulty[]).map(d=><button key={d} onClick={()=>applySettings({...settings,difficulty:d})}
           className={`px-3 py-1.5 rounded-full font-bold ${settings.difficulty===d?'bg-amber-500 text-black':'bg-white/15'}`}>{DIFF[d].label}</button>)}
       </div>
     </div>
   </div></main>}

  {screen==='levels'&&<main className="h-full overflow-y-auto p-4 sm:p-8 max-w-6xl mx-auto">
   <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
     <h1 className="text-3xl sm:text-4xl font-black text-amber-300">Twelve Labors</h1>
     <p className="text-amber-200">⭐ {totalStars}/36 · 🪙 {prog.coins}</p>
     <button className="btn" onClick={()=>setScreen('menu')}>Menu</button></div>
   <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 pb-8">
    {LEVELS.map(l=>{const locked=l.id>prog.unlocked;const st=prog.stars[l.id]||0;
      return <button key={l.id} disabled={locked} onClick={()=>start(l)}
      className="relative rounded-2xl overflow-hidden text-left aspect-[4/5] sm:aspect-[4/3] group disabled:opacity-50 shadow-xl">
      <img src={l.env} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition" alt=""/>
      <AnimSprite sprite={l.sprite} cls="absolute right-0 bottom-12 w-24 h-24 sm:w-32 sm:h-32"/>
      <span className="absolute inset-x-0 bottom-0 bg-black/75 p-2 sm:p-3">
        <b className="text-amber-300 text-sm sm:text-base">{l.id}. {l.title}</b><br/>
        <small>{locked?'🔒 Locked':prog.completed.includes(l.id)?'✅ Completed':'▶ Play'} · {l.enemy}</small><br/>
        <small className="text-amber-300">{'★'.repeat(st)}{'☆'.repeat(3-st)}</small>
      </span></button>;})}
   </div></main>}

  {screen==='intro'&&<main className="relative h-full overflow-y-auto grid place-items-center p-4">
   <img src={level.env} className="fixed inset-0 w-full h-full object-cover opacity-55" alt=""/>
   <div className="relative max-w-xl w-full bg-black/70 backdrop-blur rounded-3xl border border-amber-500/40 p-6 text-center shadow-2xl my-4">
     <p className="tracking-[.35em] text-amber-200 text-sm">LABOR {level.id} OF 12 · {DIFF[settings.difficulty].label.toUpperCase()}</p>
     <h1 className="text-3xl sm:text-5xl font-black text-amber-300 my-2">{level.title}</h1>
     <AnimSprite sprite={level.sprite} cls="w-44 h-44 sm:w-56 sm:h-56 mx-auto"/>
     <p className="text-lg font-bold">{level.enemy}</p>
     <p className="text-white/90 mt-2">{level.story}</p>
     <p className="mt-3 bg-amber-500/15 border border-amber-500/40 rounded-xl px-4 py-2 text-amber-100">
       🎯 {level.id===5?'Open 3 sluice gates in 90 seconds':level.id===11?'Collect 5 golden apples & subdue Ladon':level.id===3?'Capture the hind — wear it down':`Defeat ${level.enemy}`} · {level.mechanicLabel}</p>
     <p className="mt-3 text-sm text-white/80">⚔ Space/J/click = attack · ⬆ jump · Shift dash · S block</p>
     <div className="flex flex-wrap justify-center gap-3 mt-5">
       <button data-testid="begin" className="btn text-xl !px-8" onClick={()=>{enterFullscreen();startMusic();setScreen('game');}}>⚔ Begin</button>
       <button className="btn !bg-white/90" onClick={()=>setScreen('levels')}>Levels</button>
     </div>
   </div></main>}

  {screen==='game'&&<main className="relative h-full w-full overflow-hidden bg-black select-none"
    data-testid="game" data-php={php} data-ehp={ehp} data-score={hud?.score??0}>
   <div className="absolute inset-0 grid place-items-center"
     onPointerDown={e=>{if((e.target as HTMLElement).closest('button'))return;
       input.attack=true;clearTimeout(pressTimers.attack);
       pressTimers.attack=setTimeout(()=>{input.attack=false;},170);}}>
     <div className="game-stage">
       <PhaserGame key={`${level.id}-${attempt}`} level={level} onState={onHud} onEnd={end}/>
     </div>
   </div>
   {/* HUD overlay */}
   <div className="absolute top-0 inset-x-0 z-20 p-2 sm:p-3 pointer-events-none">
     <div className="flex items-start gap-2">
       <div className="flex-1 min-w-0">
         <div className="font-black text-sm sm:text-lg drop-shadow">🦸 Hercules <span data-testid="php">{php}</span></div>
         <div className="h-3.5 bg-black/60 border border-white/30 rounded overflow-hidden max-w-md">
           <div className="h-full bg-green-500 transition-all duration-200" style={{width:`${Math.max(0,php)}%`}}/></div>
         <div className="h-2 bg-black/60 border border-white/20 rounded overflow-hidden max-w-md mt-1">
           <div className="h-full bg-amber-400 transition-all duration-150" style={{width:`${stamina}%`}}/></div>
       </div>
       <div className="text-center shrink-0">
         <div className="font-black text-amber-300 text-sm sm:text-lg drop-shadow">{level.id}. {level.title}</div>
         <div className="hidden sm:block text-xs sm:text-sm bg-black/50 rounded-full px-3 py-0.5">
           🏆 {hud?.score??0} · 🪙 {hud?.coins??0} · 🍎 {hud?.apples??0} · ⏱ {fmt(hud?.time??0)}
           {hud&&hud.combo>1?` · 🔥 ${hud.combo} COMBO`:''}{hud?.objective?` · ${hud.objective}`:''}</div>
       </div>
       <div className="flex-1 min-w-0 text-right">
         <div className="font-black text-sm sm:text-lg drop-shadow">{level.enemy} <span data-testid="ehp">{ehp}</span>
           <small className="text-white/70"> Phase {hud?.phase??1}/3</small></div>
         <div className="h-3.5 bg-black/60 border border-white/30 rounded overflow-hidden max-w-md ml-auto">
           <div className="h-full bg-red-500 transition-all duration-200 ml-auto" style={{width:`${Math.max(0,ehp/ehpMax*100)}%`}}/></div>
         <div className="flex gap-1.5 justify-end mt-1.5 pointer-events-auto">
           <button className="hud-btn" onClick={togglePause}>{paused?'▶':'⏸'}</button>
           <button className="hud-btn" onClick={()=>start(level,true)}>🔁</button>
           <button className="hud-btn" onClick={toggleMute}>{muted?'🔇':'🔊'}</button>
           <button className="hud-btn" onClick={()=>{setPaused(false);controls.paused=false;setScreen('levels');}}>🗺</button>
           <button data-fs-btn className="hud-btn !bg-amber-400 text-black" onClick={toggleFullscreen}>⛶</button>
         </div>
       </div>
     </div>
   </div>
   <p className="controls-hint absolute bottom-1 inset-x-0 z-10 text-center text-amber-200/90 font-bold text-xs sm:text-sm pointer-events-none drop-shadow">
     ◀ BACK A · ▶ FORWARD D · ⬆ JUMP W · ⚔ ATTACK Space/J · 🔥 HEAVY K · 💨 DASH Shift · 🛡 BLOCK S</p>
   {/* touch controls */}
   <div className="touch-row absolute bottom-6 inset-x-2 z-20 flex justify-between items-end pointer-events-none">
     <div className="flex gap-1 sm:gap-2 pointer-events-auto">
       <TouchBtn k="left" icon="◀" label="BACK" aria="Move back left"/>
       <TouchBtn k="right" icon="▶" label="FORWARD" aria="Move forward right"/>
       <TouchBtn k="block" icon="🛡" label="BLOCK" aria="Block"/>
     </div>
     <div className="flex gap-1 sm:gap-2 pointer-events-auto">
       <TouchBtn k="dash" icon="💨" label="DASH" aria="Dash dodge"/>
       <TouchBtn k="jump" icon="⬆" label="JUMP" aria="Jump"/>
       <TouchBtn k="heavy" icon="🔥" label="HEAVY" cls="!bg-orange-500/60" aria="Heavy attack"/>
       <TouchBtn k="attack" icon="⚔" label="ATTACK" cls="touch-atk !bg-red-500/70" aria="Attack"/>
     </div>
   </div>
   {paused&&!result&&<div className="absolute inset-0 z-30 bg-black/70 grid place-items-center p-4">
     <div className="text-center"><h2 className="text-4xl font-black text-amber-300 mb-5">⏸ Paused</h2>
       <div className="flex flex-wrap justify-center gap-3">
         <button className="btn" onClick={togglePause}>▶ Resume</button>
         <button className="btn !bg-white/90" onClick={()=>start(level,true)}>🔁 Restart</button>
         <button className="btn !bg-white/90" onClick={()=>{setPaused(false);controls.paused=false;setScreen('levels');}}>Levels</button>
         {fsBtn}
       </div></div></div>}
   {result&&<div className="absolute inset-0 z-30 bg-black/70 grid place-items-center p-4 overflow-y-auto">
     <div className="text-center max-w-lg w-full py-4">
       <h2 data-testid="result" className="text-4xl sm:text-6xl font-black text-amber-300">{result.win?'🏆 VICTORY!':'💀 DEFEATED'}</h2>
       {result.win&&<p className="text-4xl my-2 text-amber-300">{'★'.repeat(result.stars)}{'☆'.repeat(3-result.stars)}
         <span className="inline-grid place-items-center w-12 h-12 rounded-full border-2 border-amber-400 bg-amber-500/20 text-2xl align-middle ml-2">{result.stats.rank}</span></p>}
       <p className="my-2">{result.win?`Labor ${level.id} complete.${level.id<12?' Next labor unlocked!':' All twelve labors complete!'}`:'Try again, hero — dodge the ❗ flash, then strike.'}</p>
       <div className="grid grid-cols-3 gap-2 my-4 text-sm">
         {[['Score',result.stats.score],['Time',fmt(result.stats.time)],['Coins 🪙',result.stats.coins],
           ['Hits',result.stats.hits],['Best combo',result.stats.maxCombo],['Apples 🍎',result.stats.apples]].map(([k,v])=>
           <div key={k as string} className="bg-white/10 rounded-xl px-2 py-2"><b className="block text-amber-200">{v}</b>{k}</div>)}
       </div>
       <div className="flex flex-wrap justify-center gap-3">
         {result.win&&level.id<12&&<button data-testid="next" className="btn" onClick={()=>start(LEVELS[level.id])}>Next Labor ▶</button>}
         <button className="btn !bg-white/90" onClick={()=>start(level,true)}>🔁 Retry</button>
         <button className="btn !bg-white/90" onClick={()=>setScreen('levels')}>Levels</button>
       </div>
     </div></div>}
  </main>}
 </div>;
}
