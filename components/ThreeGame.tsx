'use client';
import {useEffect,useRef} from 'react';
import * as THREE from 'three';
import type {Level} from '@/lib/levels';
import {input,controls,sfx,type Hud,type Stats} from '@/components/PhaserGame';

// Real 3D mode: high-detail animated sprite billboards (generated sprite sheets)
// in a lit 3D arena. Same combat/progress as 2D.
const ARENA_R=16;
const PALETTES=[0x2e4a2a,0x274435,0x3a4a2e,0x4a5568,0x5a4a2e,0x2e4a5a,0x6a5a3a,0x4a3a4a,0x5a3a3a,0x6a4a2a,0x2e5a3a,0x2a1a2e];
type Rig={g:THREE.Group;animate:(st:string,dt:number,t:number,speed:number)=>void;setFlash:(c:number|null)=>void;barY:number;update:(cam:THREE.Camera,face:number,height:number)=>void};

const mat=(c:number,rough=0.85)=>new THREE.MeshStandardMaterial({color:c,roughness:rough,metalness:0.05,flatShading:true});
function mesh(geo:THREE.BufferGeometry,c:number,x=0,y=0,z=0,sx=1,sy=1,sz=1){
  const m=new THREE.Mesh(geo,mat(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);
  m.castShadow=true;m.receiveShadow=true;return m;}
const box=(w:number,h:number,d:number,c:number,x=0,y=0,z=0)=>mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z);
const sph=(r:number,c:number,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>mesh(new THREE.SphereGeometry(r,10,8),c,x,y,z,sx,sy,sz);
const cyl=(rt:number,rb:number,h:number,c:number,x=0,y=0,z=0)=>mesh(new THREE.CylinderGeometry(rt,rb,h,9),c,x,y,z);
const cone=(r:number,h:number,c:number,x=0,y=0,z=0)=>mesh(new THREE.ConeGeometry(r,h,9),c,x,y,z);
// ---------- animated sprite billboards (generated sprite sheets) ----------
// 8 frames per sheet: idle, move1, move2, special/telegraph, attack, alt, hurt, end.
// Cylindrical billboard: plane stays upright, yaws to camera; flip follows
// screen-space facing so the detailed painted sprite always reads correctly.
const SPRITE_SIZE:Record<string,number>={hercules:5.1,lion:6.3,hydra:6.8,hind:5.8,boar:6.0,
  minotaur:6.0,'stymphalian-bird':6.0,'cretan-bull':6.5,mare:6.3,hippolyta:5.8,geryon:6.8,
  ladon:7.1,cerberus:7.1,pegasus:6.3,medusa:5.8,centaur:6.3};
// sheets painted facing left instead of right
const FACES_LEFT=new Set(['mare','pegasus']);
let blobTex:THREE.Texture|null=null;
function shadowBlobTexture(){
  if(blobTex)return blobTex;
  const c=document.createElement('canvas');c.width=c.height=128;
  const x=c.getContext('2d')!;
  const grad=x.createRadialGradient(64,64,4,64,64,62);
  grad.addColorStop(0,'rgba(0,0,0,0.55)');grad.addColorStop(0.65,'rgba(0,0,0,0.32)');
  grad.addColorStop(1,'rgba(0,0,0,0)');
  x.fillStyle=grad;x.fillRect(0,0,128,128);
  blobTex=new THREE.CanvasTexture(c);return blobTex;}
function buildBillboard(name:string,isHero=false):Rig{
  const size=SPRITE_SIZE[name]||4.5;
  const g=new THREE.Group();
  const tex=new THREE.TextureLoader().load(`/assets/sprites/${name}.png`);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  tex.wrapS=THREE.RepeatWrapping;tex.repeat.set(1/8,1);tex.offset.set(0,0);
  const material=new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:0.32,
    side:THREE.DoubleSide,toneMapped:false});
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(size,size),material);
  // sprite content bottom sits ~83% down the frame: anchor feet at group origin
  const feetY=size*0.335;
  plane.position.y=feetY;plane.castShadow=true;
  plane.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
    map:tex,alphaTest:0.45});
  const inner=new THREE.Group();inner.add(plane);g.add(inner);
  const blob=new THREE.Mesh(new THREE.PlaneGeometry(size*0.92,size*0.34),
    new THREE.MeshBasicMaterial({map:shadowBlobTexture(),transparent:true,depthWrite:false}));
  blob.rotation.x=-Math.PI/2;blob.position.y=0.03;blob.renderOrder=1;g.add(blob);
  let frame=-1,phase=Math.random()*6,atkT=9,prevSt='',flip=1,flashC:number|null=null;
  const setFrame=(f:number)=>{if(f!==frame){frame=f;tex.offset.x=f/8;}};
  const animate=(st:string,dt:number,t:number,speed:number)=>{
    const moving=speed>0.4;
    phase+=dt*(moving?9.5:2.4);
    if((st==='attack'||st==='heavy')&&prevSt!==st)atkT=0;
    prevSt=st;atkT+=dt;
    let bob=0,sx=1,sy=1,tilt=0,lunge=0;
    if(isHero){
      if(st==='attack'||st==='heavy'){setFrame(atkT<0.1?5:4);
        const k=Math.min(1,atkT/0.3);lunge=Math.sin(k*Math.PI)*0.42;sx=1+Math.sin(k*Math.PI)*0.07;sy=0.98;}
      else if(st==='hurt'){setFrame(6);tilt=-0.13;}
      else if(st==='block'){setFrame(5);sy=0.94;bob=-0.05;}
      else if(st==='dash'){setFrame(1);sx=1.16;sy=0.9;tilt=0.16;}
      else if(st==='jump'){setFrame(3);sy=1.04;tilt=0.06;}
      else if(st==='victory'){setFrame(7);bob=Math.abs(Math.sin(t*5))*0.22;}
      else if(st==='defeated'){setFrame(6);tilt=-0.5;bob=-0.25;sy=0.92;}
      else if(moving){setFrame(Math.floor(phase)%2?2:1);
        bob=Math.abs(Math.sin(phase))*0.1;sy=1+Math.sin(phase*2)*0.02;tilt=0.05;}
      else{setFrame(0);bob=Math.sin(t*2.2)*0.035;sy=1+Math.sin(t*2.2)*0.018;}
    }else{
      if(st==='defeated'){setFrame(7);bob=-size*0.045;}
      else if(st==='attack'){setFrame(atkT<0.16?4:5);
        const k=Math.min(1,atkT/0.42);lunge=Math.sin(k*Math.PI)*0.5;sx=1+Math.sin(k*Math.PI)*0.08;}
      else if(st==='telegraph'){setFrame(3);sy=0.93;bob=-0.06;
        tilt=Math.sin(t*34)*0.025;sx=1+Math.sin(t*20)*0.02;}
      else if(st==='stunned'){setFrame(6);tilt=Math.sin(t*5)*0.11;bob=Math.sin(t*5)*0.04;}
      else if(st==='hurt'){setFrame(6);tilt=0.1;}
      else if(st==='recover'){setFrame(3);sy=1+Math.sin(t*7)*0.03;bob=0.02;}
      else if(moving){setFrame(Math.floor(phase)%2?2:1);
        bob=Math.abs(Math.sin(phase))*0.11;sy=1+Math.sin(phase*2)*0.02;tilt=0.04;}
      else{setFrame(0);bob=Math.sin(t*2.1)*0.04;sy=1+Math.sin(t*2.1)*0.02;}
    }
    inner.position.y=bob;
    inner.position.x=flip*lunge;
    inner.scale.set(flip*sx,sy,1);
    inner.rotation.z=flip*tilt;
  };
  const setFlash=(c:number|null)=>{flashC=c;
    if(c===null)material.color.setHex(0xffffff);
    else material.color.setHex(0xffffff).lerp(new THREE.Color(c),0.55);};
  const update=(cam:THREE.Camera,face:number,height:number)=>{
    // cylindrical billboard: yaw inner group toward camera (group itself faces `face`)
    const wp=new THREE.Vector3();g.getWorldPosition(wp);
    const worldYaw=Math.atan2(cam.position.x-wp.x,cam.position.z-wp.z);
    inner.rotation.y=worldYaw-face;
    // flip by screen-space facing: forward vs camera-right
    const fwd=new THREE.Vector3(Math.sin(face),0,Math.cos(face));
    const camRight=new THREE.Vector3(1,0,0).applyQuaternion(cam.quaternion);camRight.y=0;camRight.normalize();
    const dot=fwd.dot(camRight);
    if(Math.abs(dot)>0.18)flip=(dot>0?1:-1)*(FACES_LEFT.has(name)?-1:1);
    // shadow blob stays on the ground, shrinks/fades with height
    const k=THREE.MathUtils.clamp(1-height/7,0,1);
    blob.position.y=-height+0.03;
    blob.scale.setScalar(Math.max(0.25,k));
    (blob.material as THREE.MeshBasicMaterial).opacity=height>6?0:0.55+0.45*k;
    blob.visible=height<=6;
  };
  return{g,animate,setFlash,barY:size*0.68,update};
}
function buildHercules():Rig{return buildBillboard('hercules',true);}
function buildEnemy(sprite:string):Rig{return buildBillboard(sprite);}

export default function ThreeGame({level,onState,onEnd}:{level:Level;onState:(h:Hud)=>void;onEnd:(win:boolean,s:Stats)=>void}){
 const ref=useRef<HTMLDivElement>(null);
 const bannerRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const host=ref.current;if(!host)return;
  const diff=controls.difficulty==='easy'?{hp:0.75,dmg:0.7}:controls.difficulty==='hard'?{hp:1.35,dmg:1.4}:{hp:1,dmg:1};
  const ehpMax=Math.round(level.enemyHp*diff.hp),eDmg=Math.round(level.damage*diff.dmg);
  const flying=level.id===6;
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  host.appendChild(renderer.domElement);
  renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none;border-radius:12px';
  const scene=new THREE.Scene();
  const sky=new THREE.Color(PALETTES[level.id-1]).lerp(new THREE.Color(0x87b5d8),level.id===12?0.05:0.45);
  scene.background=sky;scene.fog=new THREE.Fog(sky,26,72);
  const camera=new THREE.PerspectiveCamera(52,16/9,0.1,200);
  camera.position.set(0,10,18);
  scene.add(new THREE.HemisphereLight(0xcfe4ff,0x4a3a26,0.95));
  const sun=new THREE.DirectionalLight(level.id===12?0xff9a6a:0xfff0d0,2.0);
  sun.position.set(14,22,10);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;
  scene.add(sun);
  // backdrop: level art on a far curved wall
  new THREE.TextureLoader().load(level.env,tex=>{tex.colorSpace=THREE.SRGBColorSpace;
    const wall=new THREE.Mesh(new THREE.CylinderGeometry(46,46,30,32,1,true,Math.PI*0.65,Math.PI*0.9),
      new THREE.MeshBasicMaterial({map:tex,side:THREE.BackSide,fog:false}));
    wall.position.y=11;scene.add(wall);});
  // ground: procedural stone arena disc + outer terrain
  const groundTex=(()=>{const c=document.createElement('canvas');c.width=c.height=512;
    const x=c.getContext('2d')!;x.fillStyle='#8a7a5e';x.fillRect(0,0,512,512);
    for(let i=0;i<2600;i++){x.fillStyle=`rgba(${90+Math.random()*80|0},${75+Math.random()*60|0},${50+Math.random()*40|0},0.5)`;
      x.fillRect(Math.random()*512,Math.random()*512,3+Math.random()*9,3+Math.random()*9);}
    x.strokeStyle='rgba(60,48,32,0.55)';x.lineWidth=3;
    for(let r=42;r<380;r+=56){x.beginPath();x.arc(256,256,r,0,Math.PI*2);x.stroke();}
    for(let a=0;a<16;a++){x.beginPath();x.moveTo(256,256);
      x.lineTo(256+Math.cos(a/16*Math.PI*2)*380,256+Math.sin(a/16*Math.PI*2)*380);x.stroke();}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;})();
  const arena=new THREE.Mesh(new THREE.CircleGeometry(ARENA_R+1.2,40),
    new THREE.MeshStandardMaterial({map:groundTex,roughness:0.95}));
  arena.rotation.x=-Math.PI/2;arena.receiveShadow=true;scene.add(arena);
  const outer=new THREE.Mesh(new THREE.CircleGeometry(60,32),mat(PALETTES[level.id-1]));
  outer.rotation.x=-Math.PI/2;outer.position.y=-0.06;outer.receiveShadow=true;scene.add(outer);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(ARENA_R+0.6,0.16,8,56),mat(0xd4af37,0.4));
  ring.rotation.x=Math.PI/2;ring.position.y=0.1;scene.add(ring);
  // columns, trees, rocks, torches
  const torchLights:THREE.PointLight[]=[];const flames:THREE.Mesh[]=[];
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2,r=ARENA_R+3.4;
    const col=new THREE.Group();col.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
    col.add(box(1.5,0.6,1.5,0xb8a888,0,0.3,0));
    col.add(cyl(0.52,0.6,5.6,0xcabfa2,0,3.4,0));
    col.add(box(1.5,0.55,1.5,0xb8a888,0,6.45,0));
    if(i%3===0){const fl=cone(0.34,0.95,0xff9a2e,0,7.25,0);
      (fl.material as THREE.MeshStandardMaterial).emissive=new THREE.Color(0xff7a1e);
      (fl.material as THREE.MeshStandardMaterial).emissiveIntensity=1.6;
      col.add(fl);flames.push(fl);
      const pl=new THREE.PointLight(0xff9a4a,14,17,1.8);pl.position.y=7.4;col.add(pl);torchLights.push(pl);}
    scene.add(col);}
  for(let i=0;i<16;i++){const a=Math.random()*Math.PI*2,r=ARENA_R+6+Math.random()*13;
    const tree=new THREE.Group();tree.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
    const h=2.6+Math.random()*1.8;
    tree.add(cyl(0.22,0.36,h,0x5a4230,0,h/2,0));
    tree.add(cone(1.5+Math.random(),3.4,level.id===12?0x2e2438:0x2e5a34,0,h+1.6,0));
    tree.add(cone(1.05,2.4,level.id===12?0x3a2e48:0x3a7a42,0,h+3.1,0));
    scene.add(tree);}
  for(let i=0;i<12;i++){const a=Math.random()*Math.PI*2,r=ARENA_R+2+Math.random()*9;
    const rock=mesh(new THREE.DodecahedronGeometry(0.5+Math.random()*0.9),0x8a8578,Math.cos(a)*r,0.35,Math.sin(a)*r);
    rock.rotation.set(Math.random()*3,Math.random()*3,0);scene.add(rock);}
  // platforms (standable)
  type Plat={x:number;z:number;w:number;d:number;top:number};
  const plats:Plat[]=[{x:-7,z:-4,w:4.6,d:3,top:1.5},{x:7,z:-4,w:4.6,d:3,top:1.5},{x:0,z:-9,w:5.4,d:3,top:2.6}];
  plats.forEach(p=>{const m=box(p.w,p.top,p.d,0x9a8a6e,p.x,p.top/2,p.z);m.receiveShadow=true;scene.add(m);
    scene.add(box(p.w+0.3,0.22,p.d+0.3,0xd4af37,p.x,p.top+0.08,p.z));});
  const groundAt=(x:number,z:number)=>{let g=0;
    for(const p of plats)if(Math.abs(x-p.x)<p.w/2&&Math.abs(z-p.z)<p.d/2)g=Math.max(g,p.top+0.18);
    return g;};
  // pickups
  type Pickup={g:THREE.Group;kind:string;active:boolean;baseY:number};
  const pickups:Pickup[]=[];
  const spawnPickup=(x:number,z:number,kind:string,y?:number)=>{
    const g=new THREE.Group();const gy=y??(groundAt(x,z)+1.0);
    if(kind==='apple'){g.add(sph(0.34,0xffc21c,0,0,0));
      g.add(cyl(0.04,0.04,0.3,0x6b4423,0,0.4,0));
      const leaf=sph(0.16,0x3fae4a,0.16,0.45,0,1.4,0.4,0.7);g.add(leaf);}
    else{g.add(sph(0.3,0xff3b5c,-0.18,0.12,0));g.add(sph(0.3,0xff3b5c,0.18,0.12,0));
      const tip=cone(0.36,0.62,0xff3b5c,0,-0.28,0);tip.rotation.x=Math.PI;g.add(tip);}
    g.position.set(x,gy,z);scene.add(g);
    const pk={g,kind,active:true,baseY:gy};pickups.push(pk);return pk;};
  spawnPickup(-7,-4,'apple');spawnPickup(7,-4,'apple');spawnPickup(0,-9,'apple');
  spawnPickup(0,6,'heart');spawnPickup(-10,5,'apple');
  if(level.id===11){spawnPickup(10,5,'apple');spawnPickup(0,-2,'apple');}
  // L5 sluice gates
  const gates:{g:THREE.Group;open:boolean}[]=[];
  if(level.id===5){[[-11,-8],[0,-12.5],[11,-8]].forEach(([x,z])=>{
    const g=new THREE.Group();g.position.set(x,1.5,z);
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(0.95,0.13,8,20),mat(0x3fa7d6,0.4));
    wheel.castShadow=true;g.add(wheel);
    for(let i=0;i<4;i++){const sp=box(0.13,1.8,0.13,0xffd24a);sp.rotation.z=i*Math.PI/4;g.add(sp);}
    g.add(sph(0.24,0xffd24a));
    g.add(cyl(0.14,0.2,1.5,0x6b5a42,0,-1.2,0));
    scene.add(g);gates.push({g,open:false});});}
  // characters
  const hero=buildHercules();scene.add(hero.g);
  const enemy=buildEnemy(level.sprite);scene.add(enemy.g);
  let pegasus:Rig|null=null;
  if(level.id===11){pegasus=buildEnemy('pegasus');scene.add(pegasus.g);}
  const pPos=new THREE.Vector3(-4.5,0,3.5),ePos=new THREE.Vector3(4,flying?3.4:0,-2);
  let pVy=0,eVy=0,pFace=Math.atan2(12,-8),eFace=Math.atan2(-12,8);
  // HP bars (billboard sprites)
  const makeBar=(color:number)=>{const grp=new THREE.Group();
    const bg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x1a1a1a,depthTest:false}));
    bg.scale.set(2.3,0.3,1);grp.add(bg);
    const fg=new THREE.Sprite(new THREE.SpriteMaterial({color,depthTest:false}));
    fg.scale.set(2.16,0.2,1);fg.position.z=0.01;grp.add(fg);
    scene.add(grp);return{grp,fg};};
  const pBar=makeBar(0x3ddc5a),eBar=makeBar(0xff4444);
  // particles
  type Particle={m:THREE.Mesh;v:THREE.Vector3;life:number};
  const particles:Particle[]=[];
  const burst=(pos:THREE.Vector3,color:number,n=14,spread=3.4)=>{
    for(let i=0;i<n;i++){const m=sph(0.07+Math.random()*0.07,color,pos.x,pos.y,pos.z);
      (m.material as THREE.MeshStandardMaterial).emissive=new THREE.Color(color);
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity=0.9;
      scene.add(m);
      particles.push({m,v:new THREE.Vector3((Math.random()-0.5)*spread,Math.random()*4.2,(Math.random()-0.5)*spread),life:0.55+Math.random()*0.3});}};
  // projectiles
  type Proj={m:THREE.Mesh;v:THREE.Vector3;active:boolean};
  const projs:Proj[]=[];
  const fireProj=(from:THREE.Vector3,to:THREE.Vector3,spread=0)=>{
    const color=level.id===12?0xff6a2e:level.id===11?0xb46aff:level.id===6?0xd8b878:0x7CFC00;
    const m=sph(0.24,color,from.x,from.y,from.z);
    (m.material as THREE.MeshStandardMaterial).emissive=new THREE.Color(color);
    (m.material as THREE.MeshStandardMaterial).emissiveIntensity=1.4;
    scene.add(m);
    const dir=to.clone().sub(from).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0,1,0),spread);
    projs.push({m,v:dir.multiplyScalar(13.5),active:true});sfx.spit();};
  // state
  let php=100,ehp=ehpMax,stamina=100,score=0,coins=0,xp=0,apples=0,combo=0,maxCombo=0,hits=0,dmgTaken=0;
  let phase=1,over=false,elapsed=0,gatesOpen=0,objectiveDone=false;
  let eState='idle',eStateT=0,eCd=1.2,poise=0;
  let atkT=9,atkCd=0,comboStep=0,comboWin=0,dashT=0,dashCd=0,iframes=0,hurtT=0,blocking=false,jumps=0;
  let prevJump=false,prevAtk=false,prevHeavy=false,prevDash=false,heroState='idle',enemyAnimState='idle';
  let camYaw=0,shake=0,bannerT=0,lastHud=0,flashT=0,eFlashT=0;
  const keys=new Set<string>();
  const banner=(txt:string)=>{if(bannerRef.current){bannerRef.current.textContent=txt;
    bannerRef.current.style.opacity='1';}bannerT=1.7;};
  banner(`${level.title} — FIGHT!`);sfx.roar();
  const pushHud=(force=false)=>{
    const now=performance.now();if(!force&&now-lastHud<120)return;lastHud=now;
    onState({php:Math.ceil(php),ehp:Math.ceil(ehp),ehpMax,stamina:Math.round(stamina),score,coins,xp,apples,
      combo,time:Math.floor(elapsed),phase,enemyState:eState,
      px:0.5+pPos.x/(ARENA_R*2),ex:0.5+ePos.x/(ARENA_R*2),
      objective:level.id===5?`🌊 Gates ${gatesOpen}/3 · ⏱ ${Math.max(0,90-Math.floor(elapsed))}s`
        :level.id===11?`🍎 Apples ${Math.min(5,apples)}/5${ehp<=0?' · Ladon down':''}`:'🧊 3D'});};
  const finish=(win:boolean)=>{
    if(over)return;over=true;
    score+=(win?500+Math.max(0,600-Math.floor(elapsed)*5):0);xp+=win?50:10;
    if(win){sfx.win();burst(ePos.clone().add(new THREE.Vector3(0,1.6,0)),0xffd24a,44,6);shake=0.5;}
    else sfx.lose();
    pushHud(true);
    setTimeout(()=>onEnd(win,{time:Math.floor(elapsed),score,coins,xp,apples,hits,maxCombo,damageTaken:dmgTaken,
      rank:maxCombo>=15||score>=4000?'S':maxCombo>=10||score>=2800?'A':maxCombo>=6||score>=1800?'B':maxCombo>=3||score>=900?'C':'D'}),1000);};
  const hurtPlayer=(dmg:number,from:THREE.Vector3)=>{
    if(over||iframes>0||dashT>0)return;
    if(blocking&&stamina>=12){stamina-=12;dmg=Math.ceil(dmg*0.25);sfx.block();
      burst(pPos.clone().add(new THREE.Vector3(0,1.5,0)),0xaee2ff,10);}
    else{sfx.hurt();combo=0;hurtT=0.28;hero.setFlash(0xff5555);flashT=0.14;
      burst(pPos.clone().add(new THREE.Vector3(0,1.5,0)),0xff5555,14);shake=Math.max(shake,0.28);
      const dir=pPos.clone().sub(from);dir.y=0;dir.normalize();
      pPos.add(dir.multiplyScalar(1.1));}
    php=Math.max(0,php-dmg);dmgTaken+=dmg;iframes=0.65;pushHud(true);
    if(php<=0)finish(false);};
  const hitEnemy=(dmg:number,heavy:boolean)=>{
    const crit=heavy||comboStep===3;
    ehp=Math.max(0,ehp-dmg);hits++;combo++;maxCombo=Math.max(maxCombo,combo);
    score+=dmg*10+combo*5;xp+=crit?6:3;coins+=crit?4:2;poise+=heavy?3:1;
    crit?sfx.crit():sfx.hit();
    burst(ePos.clone().add(new THREE.Vector3(0,1.6,0)),crit?0xff8c2e:0xffe27a,crit?24:13);
    enemy.setFlash(0xff9a8a);eFlashT=0.13;shake=Math.max(shake,crit?0.32:0.16);
    const dir=ePos.clone().sub(pPos);dir.y=0;dir.normalize();
    if(!flying)ePos.add(dir.multiplyScalar(crit?1.2:0.6));
    const frac=ehp/ehpMax,newPhase=frac<=0.33?3:frac<=0.66?2:1;
    if(newPhase>phase&&ehp>0){phase=newPhase;sfx.roar();shake=0.55;
      banner(phase===2?`⚠ ${level.enemy} ENRAGED!`:'🔥 FINAL PHASE!');
      burst(ePos.clone().add(new THREE.Vector3(0,2,0)),0xff4444,34,5.5);
      spawnPickup((Math.random()-0.5)*14,(Math.random()-0.5)*10,Math.random()<0.5?'heart':'apple');}
    if(poise>=6&&ehp>0&&eState!=='stunned'){poise=0;eState='stunned';eStateT=1.9;sfx.stun();
      banner('💫 STUNNED!');score+=200;}
    pushHud(true);
    if(ehp<=0){if(level.id===11&&apples<5)banner(`🍎 Ladon down! Collect ${5-apples} more apples!`);
      else finish(true);}};
  const playerAttack=(heavy:boolean)=>{
    const cost=heavy?30:8;
    if(atkCd>0||stamina<cost||hurtT>0||over)return;
    stamina-=cost;
    comboStep=heavy?0:(comboWin>0?(comboStep%3)+1:1);
    const dmg=heavy?26:[0,9,11,17][comboStep];
    atkT=0;atkCd=heavy?0.52:0.3;comboWin=0.95;
    heroState=heavy?'heavy':'attack';
    heavy?sfx.heavySwing():sfx.swing();
    // face enemy if close (aim assist), slash arc visual
    const toE=ePos.clone().sub(pPos);const dist=Math.hypot(toE.x,toE.z);
    if(dist<12)pFace=Math.atan2(toE.x,toE.z);
    if(dist>2.2&&dist<12){const step=Math.min(dist-2.2,6.5);
      pPos.x+=toE.x/dist*step;pPos.z+=toE.z/dist*step;}
    const fwd=new THREE.Vector3(Math.sin(pFace),0,Math.cos(pFace));
    const slashPos=pPos.clone().add(fwd.clone().multiplyScalar(1.7));slashPos.y=pPos.y+1.6;
    const slash=new THREE.Mesh(new THREE.TorusGeometry(heavy?1.5:1.2,0.09,6,18,Math.PI*1.1),
      new THREE.MeshBasicMaterial({color:heavy?0xff8c2e:0xfff2b0,transparent:true,opacity:0.9}));
    slash.position.copy(slashPos);slash.rotation.set(0,pFace+Math.PI/2,0.6);scene.add(slash);
    particles.push({m:slash as any,v:new THREE.Vector3(),life:0.16});
    pPos.add(fwd.multiplyScalar(0.35));
    const dist2=Math.hypot(ePos.x-pPos.x,ePos.z-pPos.z);
    if(ehp>0&&dist2<(heavy?5.2:4.8)&&Math.abs(ePos.y-pPos.y)<3.4){
      if((level.mechanic==='dodge')&&eState!=='stunned'&&Math.random()<0.32){
        const dir=ePos.clone().sub(pPos);dir.y=0;dir.normalize();
        ePos.add(dir.multiplyScalar(3.2));banner('DODGED!');sfx.dash();return;}
      hitEnemy(dmg,heavy);}};
  // input listeners
  const kd=(e:KeyboardEvent)=>{keys.add(e.code);
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();};
  const ku=(e:KeyboardEvent)=>keys.delete(e.code);
  window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);
  let dragging=false,lastPX=0;
  const pd=(e:PointerEvent)=>{dragging=true;lastPX=e.clientX;};
  const pm=(e:PointerEvent)=>{if(dragging){camYaw-=(e.clientX-lastPX)*0.006;lastPX=e.clientX;}};
  const pu=()=>{dragging=false;};
  renderer.domElement.addEventListener('pointerdown',pd);
  window.addEventListener('pointermove',pm);window.addEventListener('pointerup',pu);
  const clickAtk=(e:PointerEvent)=>{if(e.button===0&&e.pointerType==='mouse')input.attack=true;
    setTimeout(()=>{if(!keys.has('KeyJ'))input.attack=false;},120);};
  renderer.domElement.addEventListener('pointerdown',clickAtk as any);
  // resize
  const resize=()=>{const w=host.clientWidth||960,h=host.clientHeight||540;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
  resize();const ro=new ResizeObserver(resize);ro.observe(host);
  (window as any).__hercules3D={scene,camera,renderer,getState:()=>({php,ehp,eState,phase,score,pPos:pPos.toArray(),ePos:ePos.toArray()})};
  const clock=new THREE.Clock();let raf=0;let t=0;
  const clampArena=(v:THREE.Vector3)=>{const d=Math.hypot(v.x,v.z);
    if(d>ARENA_R){v.x*=ARENA_R/d;v.z*=ARENA_R/d;return true;}return false;};
  const animate=()=>{
    raf=requestAnimationFrame(animate);
    const dt=Math.min(clock.getDelta(),0.05);
    if(controls.paused){renderer.render(scene,camera);return;}
    t+=dt;
    if(bannerT>0){bannerT-=dt;if(bannerT<=0&&bannerRef.current)bannerRef.current.style.opacity='0';}
    flames.forEach((f,i)=>{f.scale.set(1,1+Math.sin(t*13+i*2)*0.25,1);f.rotation.y=t*3+i;});
    torchLights.forEach((l,i)=>{l.intensity=13+Math.sin(t*11+i*3)*3;});
    if(!over){
      elapsed+=dt;
      if(level.id===5&&elapsed>90&&!objectiveDone){banner('⏱ The day is over!');finish(false);}
      // --- player movement (camera-relative) ---
      let mx=0,mz=0;
      if(keys.has('KeyA')||keys.has('ArrowLeft')||input.left)mx-=1;
      if(keys.has('KeyD')||keys.has('ArrowRight')||input.right)mx+=1;
      if(keys.has('KeyW')||keys.has('ArrowUp')||input.forward)mz-=1;
      if(keys.has('KeyS')||keys.has('ArrowDown')||input.back)mz+=1;
      mx+=input.joyX;mz+=input.joyY;
      const mag=Math.hypot(mx,mz);
      blocking=(keys.has('KeyF')||keys.has('KeyB')||input.block)&&pVy===0;
      const speed=blocking?0:6.4;
      let pSpeed=0;
      if(mag>0.12&&hurtT<=0){
        const nx=mx/Math.max(1,mag),nz=mz/Math.max(1,mag);
        const sin=Math.sin(camYaw),cos=Math.cos(camYaw);
        const wx=nx*cos-nz*sin,wz=-nx*sin-nz*cos;
        // camera looks toward -z rotated by camYaw: forward vector
        const fwd=new THREE.Vector3(-Math.sin(camYaw),0,-Math.cos(camYaw));
        const right=new THREE.Vector3(Math.cos(camYaw),0,-Math.sin(camYaw));
        const move=right.multiplyScalar(nx).add(fwd.multiplyScalar(-nz));
        if(move.lengthSq()>0){move.normalize();
          pPos.add(move.clone().multiplyScalar(speed*dt*Math.min(1,mag)));
          pFace=Math.atan2(move.x,move.z);pSpeed=speed*Math.min(1,mag);}
        void wx;void wz;
      }
      clampArena(pPos);
      // jump / gravity / platforms
      const jumpIn=keys.has('KeyW')||keys.has('ArrowUp')||input.jump;
      const gy=groundAt(pPos.x,pPos.z);
      if(jumpIn&&!prevJump){
        if(pPos.y<=gy+0.02){pVy=8.6;jumps=1;sfx.jump();burst(pPos.clone(),0xffffff,6,2);}
        else if(jumps<2&&stamina>=10){pVy=8.0;jumps=2;stamina-=10;sfx.djump();
          burst(pPos.clone().add(new THREE.Vector3(0,0.4,0)),0xaee2ff,12,3);}}
      prevJump=jumpIn;
      pVy-=24*dt;pPos.y+=pVy*dt;
      if(pPos.y<=gy){if(pVy<-6)burst(pPos.clone(),0xd8b98a,8,2.4);pPos.y=gy;pVy=0;jumps=0;}
      // dash
      const dashIn=keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('KeyL')||input.dash;
      if(dashIn&&!prevDash&&dashCd<=0&&stamina>=22){stamina-=22;dashT=0.22;dashCd=0.62;iframes=Math.max(iframes,0.28);sfx.dash();}
      prevDash=dashIn;
      if(dashT>0){dashT-=dt;const fwd=new THREE.Vector3(Math.sin(pFace),0,Math.cos(pFace));
        pPos.add(fwd.multiplyScalar(17*dt));clampArena(pPos);
        burst(pPos.clone().add(new THREE.Vector3(0,1,0)),0xaee2ff,2,1);}
      // attack
      const atkIn=keys.has('KeyJ')||keys.has('Space')||input.attack;
      if(atkIn&&!prevAtk)playerAttack(false);prevAtk=atkIn;
      const heavyIn=keys.has('KeyK')||input.heavy;
      if(heavyIn&&!prevHeavy)playerAttack(true);prevHeavy=heavyIn;
      atkCd-=dt;dashCd-=dt;iframes-=dt;hurtT-=dt;comboWin-=dt;
      if(comboWin<=0)combo=0;
      stamina=Math.min(100,stamina+dt*(blocking?7:17));
      heroState=hurtT>0?'hurt':dashT>0?'dash':blocking?'block':pPos.y>gy+0.05?'jump':atkT<0.34?heroState:'idle';
      atkT+=dt;
      // pickups
      pickups.forEach(pk=>{if(!pk.active)return;
        pk.g.rotation.y=t*2.4;pk.g.position.y=pk.baseY+Math.sin(t*3+pk.g.position.x)*0.16;
        if(pk.g.position.distanceTo(pPos.clone().add(new THREE.Vector3(0,1.2,0)))<1.5){
          pk.active=false;pk.g.visible=false;sfx.pickup();
          burst(pk.g.position.clone(),0xffd24a,14);
          if(pk.kind==='heart'){php=Math.min(100,php+30);}
          else{apples++;coins+=25;score+=150;
            if(level.id===11){if(apples>=5){if(ehp<=0)finish(true);else banner('🍎 5/5 — now subdue Ladon!');}
              else setTimeout(()=>{if(!over)spawnPickup((Math.random()-0.5)*16,(Math.random()-0.5)*12,'apple');},2400);}}
          pushHud(true);}});
      // gates
      gates.forEach(gt=>{if(gt.open)return;gt.g.rotation.y=t*0.8;
        if(Math.hypot(pPos.x-gt.g.position.x,pPos.z-gt.g.position.z)<2.0){
          gt.open=true;gatesOpen++;score+=400;sfx.roar();
          (gt.g.children[0] as THREE.Mesh).material=mat(0xffd24a,0.35);
          burst(gt.g.position.clone(),0x3fa7d6,36,5);
          banner(`🌊 Sluice gate ${gatesOpen}/3 open!`);
          if(gatesOpen>=3){objectiveDone=true;score+=800;banner('🌊 THE RIVER RUSHES THROUGH!');
            shake=0.6;setTimeout(()=>finish(true),900);}
          pushHud(true);}});
      // --- enemy AI ---
      eCd-=dt;eStateT-=dt;
      const toP=pPos.clone().sub(ePos);const distP=Math.hypot(toP.x,toP.z);
      const spd=(level.enemySpeed/13)*(1+(phase-1)*0.28)*(level.mechanic==='dodge'?1.5:1.15);
      let eSpeed=0;
      const ranged=level.mechanic==='spit',charger=level.mechanic==='charge';
      if(ehp>0){
        eFace=Math.atan2(toP.x,toP.z);
        switch(eState){
          case 'idle':if(distP<20){eState='chase';}break;
          case 'stunned':if(eStateT<=0){eState='chase';eCd=Math.max(eCd,0.5);}break;
          case 'telegraph':
            enemy.setFlash(Math.floor(t*11)%2?0xff6a3a:null);
            if(eStateT<=0){enemy.setFlash(null);
              eCd=(ranged?1.5:level.mechanic==='dodge'?1.05:1.35)-(phase-1)*0.22;
              if(ranged){
                const shots=level.id===2?(phase===3?[-0.3,-0.15,0,0.15,0.3]:[-0.19,0,0.19])
                  :level.id===6?(phase===3?[-0.26,-0.13,0,0.13,0.26]:[-0.17,0,0.17])
                  :phase>=2?[-0.12,0.12]:[0];
                const from=ePos.clone().add(new THREE.Vector3(0,flying?0.3:2.0,0));
                const to=pPos.clone().add(new THREE.Vector3(0,1.3,0));
                shots.forEach(s=>fireProj(from,to,s));
                eState='recover';eStateT=0.55;
              }else if(charger&&distP<3.4){
                sfx.swing();eState='attack';eStateT=0.32;
                if(distP<3.6&&Math.abs(pPos.y-ePos.y)<3)hurtPlayer(eDmg+(phase-1)*3,ePos);
              }else if(charger){
                eState='attack';eStateT=0.85;sfx.roar();
                (enemy as any).chargeDir=toP.clone();(enemy as any).chargeDir.y=0;(enemy as any).chargeDir.normalize();
                eVy=5.2;banner(level.id===1?'POUNCE!':'CHARGE!');
              }else if(level.mechanic==='slam'){
                eState='attack';eStateT=1.6;eVy=10.5;sfx.heavySwing();
                (enemy as any).slamTarget=pPos.clone();
              }else{ // dodge/leap lunge
                eState='attack';eStateT=0.45;sfx.swing();
                const dir=toP.clone();dir.y=0;dir.normalize();
                ePos.add(dir.multiplyScalar(1.6));
                if(distP<3.4&&Math.abs(pPos.y-ePos.y)<3)hurtPlayer(eDmg+(phase-1)*3,ePos);
              }}
            break;
          case 'attack':{
            eSpeed=6;
            if(charger){
              const dir=(enemy as any).chargeDir as THREE.Vector3|undefined;
              if(dir)ePos.add(dir.clone().multiplyScalar((11+phase*1.6)*dt));
              eVy-=24*dt;ePos.y+=eVy*dt;
              const egy=groundAt(ePos.x,ePos.z);
              if(clampArena(ePos)){eState='stunned';eStateT=1.6;ePos.y=egy;banner('💫 CRASHED!');
                shake=0.45;sfx.crit();burst(ePos.clone().add(new THREE.Vector3(0,1,0)),0xd8b98a,20,5);}
              else if(ePos.y<=egy&&eStateT<0.45){ePos.y=egy;eState='recover';eStateT=0.75;
                burst(ePos.clone(),0xd8b98a,12,3.6);}
              else if(eStateT<=0){ePos.y=Math.max(ePos.y,egy);eState='recover';eStateT=0.65;}
            }else if(level.mechanic==='slam'){
              const target=(enemy as any).slamTarget as THREE.Vector3|undefined;
              if(target){const dir=target.clone().sub(ePos);dir.y=0;
                if(dir.length()>0.4)ePos.add(dir.normalize().multiplyScalar(7.5*dt));}
              eVy-=24*dt;ePos.y+=eVy*dt;
              const egy=groundAt(ePos.x,ePos.z);
              if(ePos.y<=egy&&eVy<0){ePos.y=egy;shake=0.6;sfx.crit();
                burst(ePos.clone(),0xd8b98a,34,6);banner('💥 SLAM!');
                const ringM=new THREE.Mesh(new THREE.TorusGeometry(1,0.14,6,28),
                  new THREE.MeshBasicMaterial({color:0xffb35c,transparent:true,opacity:0.9}));
                ringM.rotation.x=Math.PI/2;ringM.position.set(ePos.x,0.25,ePos.z);scene.add(ringM);
                particles.push({m:ringM as any,v:new THREE.Vector3(),life:0.42});
                (ringM as any).grow=true;
                if(pPos.y<=groundAt(pPos.x,pPos.z)+0.05&&distP<4.2)hurtPlayer(eDmg+4,ePos);
                eState='recover';eStateT=0.9;}
              else if(eStateT<=0){eState='recover';eStateT=0.7;}
            }else if(eStateT<=0){eState='recover';eStateT=level.mechanic==='dodge'?0.4:0.62;}
            if(eState==='attack'&&distP<2.1&&Math.abs(pPos.y-ePos.y)<2.6)
              hurtPlayer(eDmg+(phase-1)*3,ePos);
            break;}
          case 'recover':if(eStateT<=0)eState='chase';break;
          default:{ // chase
            const atkRange=ranged?11:charger?10.5:level.mechanic==='slam'?8.5:4.6;
            const want=ranged?8.5:2.7;
            if(distP>want){const dir=toP.clone();dir.y=0;dir.normalize();
              ePos.add(dir.multiplyScalar(spd*dt));eSpeed=spd;}
            else if(ranged&&distP<5){const dir=toP.clone();dir.y=0;dir.normalize();
              ePos.add(dir.multiplyScalar(-spd*0.8*dt));eSpeed=spd*0.8;}
            clampArena(ePos);
            if(!flying)ePos.y=groundAt(ePos.x,ePos.z);
            if(eCd<=0&&distP<atkRange&&Math.abs(pPos.y-ePos.y)<5){
              eState='telegraph';
              eStateT=ranged?0.52:charger?(distP<3.4?0.36:0.66):level.mechanic==='slam'?0.56:0.43;
              banner('❗');}
          }
        }
      }
      if(flying&&ehp>0&&eState!=='stunned')
        ePos.y=3.4+Math.sin(t*2.2)*0.45;
      enemyAnimState=eState==='chase'?'idle':eState;
      // projectiles
      projs.forEach(pr=>{if(!pr.active)return;
        pr.m.position.add(pr.v.clone().multiplyScalar(dt));
        pr.m.scale.setScalar(1+Math.sin(t*16)*0.25);
        const pp=pr.m.position;
        if(pp.distanceTo(pPos.clone().add(new THREE.Vector3(0,1.3,0)))<1.15){
          pr.active=false;pr.m.visible=false;hurtPlayer(eDmg,pp);}
        else if(pp.y<0||Math.hypot(pp.x,pp.z)>ARENA_R+6){pr.active=false;pr.m.visible=false;
          burst(pp.clone(),0x9ad86a,6,2);}});
      pushHud();
      // animate rigs
      hero.g.position.copy(pPos);hero.g.rotation.y=pFace;
      hero.animate(heroState,dt,t,pSpeed);
      hero.update(camera,pFace,Math.max(0,pPos.y-groundAt(pPos.x,pPos.z)));
      enemy.g.position.copy(ePos);enemy.g.rotation.y=eFace;
      enemy.animate(enemyAnimState,dt,t,eSpeed);
      enemy.update(camera,eFace,flying?ePos.y:Math.max(0,ePos.y-groundAt(ePos.x,ePos.z)));
      if(pegasus){const a=t*0.22;
        pegasus.g.position.set(Math.cos(a)*21,8.5+Math.sin(t*1.4)*0.8,Math.sin(a)*21);
        pegasus.g.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a))+Math.PI;
        pegasus.animate('idle',dt,t,5);pegasus.update(camera,pegasus.g.rotation.y,99);}
    }else{
      hero.g.position.copy(pPos);hero.g.rotation.y=pFace;
      hero.animate(php>0?'victory':'defeated',dt,t,0);
      hero.update(camera,pFace,Math.max(0,pPos.y-groundAt(pPos.x,pPos.z)));
      enemy.g.position.copy(ePos);enemy.g.rotation.y=eFace;
      enemy.animate(ehp<=0?'defeated':'idle',dt,t,0);
      enemy.update(camera,eFace,flying?ePos.y:Math.max(0,ePos.y-groundAt(ePos.x,ePos.z)));
      if(pegasus){const a=t*0.22;
        pegasus.g.position.set(Math.cos(a)*21,8.5+Math.sin(t*1.4)*0.8,Math.sin(a)*21);
        pegasus.g.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a))+Math.PI;
        pegasus.animate('idle',dt,t,5);pegasus.update(camera,pegasus.g.rotation.y,99);}
    }
    if(flashT>0){flashT-=dt;if(flashT<=0)hero.setFlash(null);}
    if(eFlashT>0&&eState!=='telegraph'){eFlashT-=dt;if(eFlashT<=0)enemy.setFlash(phase>1&&ehp>0?0x552211:null);}
    // particles
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;
      if((p.m as any).grow){const sc=1+(0.42-p.life)*9;p.m.scale.set(sc,sc,1);
        (p.m.material as THREE.MeshBasicMaterial).opacity=Math.max(0,p.life*2);}
      else if(p.v.lengthSq()>0){p.v.y-=9*dt;p.m.position.add(p.v.clone().multiplyScalar(dt));
        if(p.m.position.y<0.06)p.m.position.y=0.06;}
      else{(p.m.material as THREE.MeshBasicMaterial).opacity=Math.max(0,p.life*5);
        p.m.rotation.z+=dt*7;}
      if(p.life<=0){scene.remove(p.m);particles.splice(i,1);}}
    // HP bars
    pBar.grp.position.set(pPos.x,pPos.y+hero.barY,pPos.z);
    pBar.fg.scale.x=2.16*Math.max(0,php/100);
    pBar.fg.position.x=-(2.16-pBar.fg.scale.x)/2;
    eBar.grp.position.set(ePos.x,ePos.y+enemy.barY,ePos.z);
    eBar.fg.scale.x=2.16*Math.max(0,ehp/ehpMax);
    eBar.fg.position.x=-(2.16-eBar.fg.scale.x)/2;
    eBar.grp.visible=ehp>0;
    hero.g.traverse(o=>{});
    if(iframes>0&&dashT<=0)hero.g.visible=Math.floor(t*14)%2===0;else hero.g.visible=true;
    // camera follow (drag to orbit)
    const focus=pPos.clone().lerp(ePos,0.22);focus.y+=1.6;
    const camDist=host.clientWidth<560?14.5:11.8;
    const desired=new THREE.Vector3(
      focus.x+Math.sin(camYaw)*camDist,focus.y+5.9,focus.z+Math.cos(camYaw)*camDist);
    camera.position.lerp(desired,1-Math.pow(0.0015,dt));
    if(shake>0){shake-=dt*1.6;
      camera.position.x+=(Math.random()-0.5)*shake;camera.position.y+=(Math.random()-0.5)*shake;}
    camera.lookAt(focus);
    renderer.render(scene,camera);
  };
  animate();pushHud(true);
  return ()=>{cancelAnimationFrame(raf);ro.disconnect();
    window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);
    window.removeEventListener('pointermove',pm);window.removeEventListener('pointerup',pu);
    renderer.dispose();host.removeChild(renderer.domElement);
    scene.traverse(o=>{const m=o as THREE.Mesh;
      if(m.isMesh){m.geometry?.dispose();
        const mm=m.material as THREE.Material|THREE.Material[];
        (Array.isArray(mm)?mm:[mm]).forEach(x=>x?.dispose());}});};
 },[level.id]);
 return <div className="relative w-full h-full">
   <div ref={ref} className="absolute inset-0"/>
   <div ref={bannerRef} className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-full bg-black/55 text-amber-300 font-black text-sm sm:text-xl whitespace-nowrap transition-opacity duration-300 pointer-events-none" style={{opacity:0}}/>
 </div>;
}
