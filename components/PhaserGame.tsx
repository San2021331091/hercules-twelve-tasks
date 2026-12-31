'use client';
import {useEffect,useRef} from 'react';
import type {Level} from '@/lib/levels';
export type Input={left:boolean;right:boolean;jump:boolean;attack:boolean;heavy:boolean;dash:boolean;block:boolean;forward:boolean;back:boolean;joyX:number;joyY:number};
export const input:Input={left:false,right:false,jump:false,attack:false,heavy:false,dash:false,block:false,forward:false,back:false,joyX:0,joyY:0};
export const controls={paused:false,muted:false,sfxVol:0.8,difficulty:'normal' as 'easy'|'normal'|'hard'};
export type Hud={php:number;ehp:number;ehpMax:number;stamina:number;score:number;coins:number;xp:number;apples:number;combo:number;time:number;phase:number;enemyState:string;px:number;ex:number;objective:string};
export type Stats={time:number;score:number;coins:number;xp:number;apples:number;hits:number;maxCombo:number;damageTaken:number;rank:string};

// ---------- synthesized WebAudio SFX (no files) ----------
let AC:AudioContext|null=null;
function ac(){ if(!AC){ try{AC=new (window.AudioContext||(window as any).webkitAudioContext)();}catch{} } if(AC?.state==='suspended')AC.resume(); return AC; }
function tone(f0:number,f1:number,dur:number,type:OscillatorType,vol=0.15,delay=0){
  if(controls.muted||controls.sfxVol<=0)return; vol*=controls.sfxVol; const ctx=ac(); if(!ctx)return;
  const t=ctx.currentTime+delay, o=ctx.createOscillator(), g=ctx.createGain();
  o.type=type; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t+dur+0.02);
}
function noise(dur:number,vol=0.12,freq=1200,delay=0){
  if(controls.muted||controls.sfxVol<=0)return; vol*=controls.sfxVol; const ctx=ac(); if(!ctx)return;
  const t=ctx.currentTime+delay, len=ctx.sampleRate*dur, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const src=ctx.createBufferSource(); src.buffer=buf;
  const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=freq;
  const g=ctx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t);
}
export const sfx={
  swing:()=>noise(0.12,0.10,2400), heavySwing:()=>noise(0.2,0.16,900),
  hit:()=>{noise(0.1,0.18,500);tone(160,60,0.12,'square',0.12);},
  crit:()=>{noise(0.18,0.22,700);tone(220,50,0.22,'sawtooth',0.16);},
  hurt:()=>tone(300,90,0.2,'sawtooth',0.14),
  jump:()=>tone(300,620,0.14,'sine',0.08), djump:()=>{tone(500,900,0.14,'sine',0.09);noise(0.1,0.05,3000);},
  dash:()=>noise(0.16,0.12,1600), block:()=>{tone(900,700,0.08,'square',0.08);noise(0.06,0.08,4000);},
  spit:()=>tone(700,200,0.18,'sine',0.1), roar:()=>{tone(90,45,0.7,'sawtooth',0.22);noise(0.6,0.14,300);},
  pickup:()=>{tone(880,880,0.09,'sine',0.1);tone(1320,1320,0.14,'sine',0.1,0.08);},
  coin:()=>tone(1560,1560,0.08,'square',0.05),
  stun:()=>tone(1200,300,0.35,'sine',0.1),
  win:()=>[523,659,784,1046].forEach((f,i)=>tone(f,f,0.35,'triangle',0.14,i*0.14)),
  lose:()=>[392,330,262,196].forEach((f,i)=>tone(f,f*0.97,0.4,'triangle',0.13,i*0.18)),
};


// ---------- procedural living-sprite rig ----------
// Single-PNG characters are redrawn each frame in horizontal strips on a canvas
// texture: top strips bend (torso/head/club), bottom slices step alternately
// (leg illusion), whole body breathes/crouches/stretches. The physics body is
// invisible; this visual follows it, so combat stays exact while the fighter
// reads as alive instead of a sliding picture.
type RigPose={bend:number;scaleY:number;legSwing:number;legAmp:number;headSway:number;bobY:number};
class Rig{
  ctx:CanvasRenderingContext2D; tex:any; img:any; w:number; h:number; slices:number; sprite:any;
  constructor(scene:any,key:string,srcKey:string,dispW:number,dispH:number,legSlices:number){
    this.w=Math.round(dispW*2); this.h=Math.round(dispH*2); this.slices=legSlices;
    this.tex=scene.textures.createCanvas(key,this.w,this.h);
    this.ctx=this.tex.getContext();
    this.img=scene.textures.get(srcKey).getSourceImage();
    this.sprite=scene.add.image(0,0,key).setDisplaySize(dispW,dispH);
  }
  draw(pose:RigPose){
    const {ctx,w,h,img}=this; ctx.clearRect(0,0,w,h);
    const N=30, stripH=h/N, srcStripH=img.height/N;
    for(let i=0;i<N;i++){
      const t=i/N; // 0 top -> 1 bottom
      const bendX=pose.bend*w*0.34*Math.pow(1-t,2);
      const headX=pose.headSway*Math.max(0,1-t*3.2);
      const destH=stripH*pose.scaleY+1.5;
      const destY=h-(h-i*stripH)*pose.scaleY;
      const legT=Math.max(0,(t-0.70)/0.30);
      if(legT>0&&pose.legAmp>0.2){
        const sw=w/this.slices, ssw=img.width/this.slices;
        for(let k=0;k<this.slices;k++){
          const step=Math.sin(pose.legSwing+k*Math.PI)*pose.legAmp*legT;
          const stepX=Math.cos(pose.legSwing+k*Math.PI)*pose.legAmp*0.55*legT;
          ctx.drawImage(img,k*ssw,i*srcStripH,ssw,srcStripH,k*sw+bendX+headX+stepX,destY-Math.max(0,step),sw,destH);
        }
      }else{
        ctx.drawImage(img,0,i*srcStripH,img.width,srcStripH,bendX+headX,destY,w,destH);
      }
    }
    this.tex.refresh();
  }
  destroy(){try{this.tex.destroy();}catch{}}
}

export default function PhaserGame({level,onState,onEnd}:{level:Level;onState:(h:Hud)=>void;onEnd:(win:boolean,s:Stats)=>void}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let game:any; let destroyed=false;
  (async()=>{
   const Phaser=(await import('phaser')).default;
   if(destroyed||!ref.current) return;
   const W=960,H=540,GROUND=H-56;
   const MIN_SEP=215; // sprites never overlap: bodies stay >=215px apart (visuals ~240/305px wide)
   const ranged=level.mechanic==='spit'; const charger=level.mechanic==='charge'; const dodger=level.mechanic==='dodge'||level.mechanic==='leap';
   class Scene extends Phaser.Scene{
    player:any;enemy:any;keys:any;projectiles:any;pickups:any;fx:any;banner:any;stateTxt:any;
    diff=controls.difficulty==='easy'?{hp:0.75,dmg:0.7}:controls.difficulty==='hard'?{hp:1.35,dmg:1.4}:{hp:1,dmg:1};
    ehpMax=Math.round(level.enemyHp*this.diff.hp);eDmg=Math.round(level.damage*this.diff.dmg);
    php=100;ehp=this.ehpMax;gates=0;objectiveDone=false;stamina=100;score=0;coins=0;xp=0;apples=0;combo=0;maxCombo=0;hits=0;dmgTaken=0;
    phase=1;over=false;startAt=0;elapsed=0;lastHud=0;
    facing=1;jumps=0;coyoteUntil=0;jumpBufferUntil=0;prevJump=false;prevLight=false;prevHeavy=false;prevDash=false;
    atkUntil=0;atkCooldownUntil=0;comboStep=0;comboWindowUntil=0;dashUntil=0;dashCdUntil=0;iframesUntil=0;hurtUntil=0;blocking=false;
    eState='idle';eStateUntil=0;eAtkCdUntil=0;staggerUntil=0;staggerCdUntil=0;chainAtk=false;minDist=9999;poise=0;stunUntil=0;chargeDir=0;wasPaused=false;landedAt=0;prevVy=0;
    heroVis:any;enemyRig:any;enemyVis:any;heroShadow:any;enemyShadow:any;heroPhase=0;enemyPhase=0;atkStart=0;atkDur=210;atkHeavy=false;eHurtUntil=0;roarUntil=0;slamAir=false;
    sheetEnemy=true;heroAnim='';enemyAnim=''; // every enemy animated sheet
    preload(){this.load.image('bg',level.env);this.load.image('hero','/assets/chars/hercules-battle.png');/* enemy visual = animated sheet; no static char image (avoid 404) */
      // animated sheets: 8 frames 384x384 (idle,move1,move2,special,attack,alt,hurt,end)
      this.load.spritesheet('heroSheet','/assets/sprites/hercules.png',{frameWidth:384,frameHeight:384});
      this.load.spritesheet('enemySheet',`/assets/sprites/${level.sprite}.png`,{frameWidth:384,frameHeight:384});
      if(level.id===11)this.load.spritesheet('pegasusSheet','/assets/sprites/pegasus.png',{frameWidth:384,frameHeight:384});}
    makeAnims(){
      const mk=(key:string,tex:string,frames:number[],rate:number,repeat=-1)=>{
        if(!this.anims.exists(key))this.anims.create({key,frames:frames.map(f=>({key:tex,frame:f})),frameRate:rate,repeat});};
      mk('hero-idle','heroSheet',[0],4);mk('hero-run','heroSheet',[1,2],11);mk('hero-jump','heroSheet',[3],6);
      mk('hero-attack','heroSheet',[5,4],13,0);mk('hero-block','heroSheet',[5],6);mk('hero-hurt','heroSheet',[6],6);
      mk('hero-victory','heroSheet',[7],5);mk('hero-dash','heroSheet',[1],8);
      if(this.sheetEnemy){
        mk('enemy-idle','enemySheet',[0],4);mk('enemy-walk','enemySheet',[1,2],9);mk('enemy-telegraph','enemySheet',[3],7);
        mk('enemy-attack','enemySheet',[4],10,0);mk('enemy-alt','enemySheet',[5],9);mk('enemy-hurt','enemySheet',[6],6);
        mk('enemy-defeated','enemySheet',[7],4);
      }
    }
    playAnim(vis:any,cur:string,key:string){if(cur!==key){vis.play(key,true);return key;}return cur;}
    makeTextures(){
      const g=this.make.graphics({x:0,y:0},false);
      g.fillStyle(0xffffff,1);g.fillCircle(6,6,6);g.generateTexture('dot',12,12);g.clear();
      g.fillStyle(0x7CFC00,1);g.fillCircle(10,10,9);g.fillStyle(0xd8ffb0,1);g.fillCircle(7,7,4);g.generateTexture('orb',20,20);g.clear();
      // golden apple
      g.fillStyle(0xffc21c,1);g.fillCircle(14,17,12);g.fillStyle(0xffe89a,1);g.fillCircle(9,12,5);
      g.fillStyle(0x6b4423,1);g.fillRect(13,2,3,7);g.fillStyle(0x3fae4a,1);g.fillEllipse(20,5,12,6);g.generateTexture('apple',28,30);g.clear();
      // heart
      g.fillStyle(0xff3b5c,1);g.fillCircle(9,10,8);g.fillCircle(21,10,8);g.fillTriangle(2,13,28,13,15,28);
      g.fillStyle(0xffb3c1,1);g.fillCircle(8,8,3);g.generateTexture('heart',30,30);g.clear();
      // stone platform
      g.fillStyle(0x4a3b2c,1);g.fillRect(0,0,180,22);g.fillStyle(0x8a7355,1);g.fillRect(0,0,180,7);
      g.fillStyle(0x2e241a,1);for(let x=14;x<180;x+=34)g.fillRect(x,8,3,12);
      g.lineStyle(2,0xffd98a,0.5);g.lineBetween(0,1,180,1);g.generateTexture('plat',180,22);g.clear();
      // sluice gate wheel (L5)
      g.lineStyle(7,0x3fa7d6,1);g.strokeCircle(26,26,20);g.lineStyle(5,0xffd24a,1);
      g.lineBetween(26,6,26,46);g.lineBetween(6,26,46,26);g.lineBetween(12,12,40,40);g.lineBetween(40,12,12,40);
      g.fillStyle(0xffd24a,1);g.fillCircle(26,26,7);g.generateTexture('gate',52,52);g.destroy();
    }
    create(){
     this.makeTextures();
     this.add.image(W/2,H/2,'bg').setDisplaySize(W,H).setTint(0xbbbbbb);
     this.add.rectangle(W/2,H-28,W,56,0x1a1208,0.55);
     const platforms=this.physics.add.staticGroup();
     const ground=this.add.rectangle(W/2,GROUND+28,W,56,0x000000,0);this.physics.add.existing(ground,true);platforms.add(ground as any);
     const platDefs:[number,number,number][]=[[210,392,1],[480,318,1.15],[745,392,1],[480,205,0.8]];
     platDefs.forEach(([x,y,s])=>{const p=platforms.create(x,y,'plat');p.setScale(s,1).refreshBody();p.setAlpha(0.95);});
     // pickups on platforms
     this.pickups=this.physics.add.group({allowGravity:false,immovable:true});
     const spawnPickup=(x:number,y:number,kind:string)=>{const p=this.pickups.create(x,y,kind);p.setData('kind',kind);p.body.setAllowGravity(false);
       this.tweens.add({targets:p,y:y-9,duration:750,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});return p;};
     spawnPickup(210,352,'apple');spawnPickup(745,352,'apple');spawnPickup(level.id===5?630:480,level.id===5?352:272,'heart');spawnPickup(480,162,'apple');
     if(level.id===5){spawnPickup(120,GROUND-46,'gate');spawnPickup(480,272-0,'gate');spawnPickup(840,GROUND-46,'gate');}
     if(level.id===11){spawnPickup(330,352,'apple');spawnPickup(630,352,'apple');}
     (this as any).spawnPickup=spawnPickup;
     // player
     this.player=this.physics.add.sprite(170,GROUND-110,'heroSheet',0);this.player.setDisplaySize(132,168);
     this.player.body.setSize(58,150);this.player.body.setOffset(this.player.width/2-29,this.player.height-152);
     this.player.setCollideWorldBounds(true);this.player.setMaxVelocity(760,1050);this.player.setDragX(1400);
     // enemy
     const es=level.id===12?270:level.id===2?255:225;
     this.enemy=this.physics.add.sprite(680,GROUND-120,'enemySheet',0);this.enemy.setDisplaySize(es,es*0.92);
     this.enemy.body.setSize(96,168);this.enemy.body.setOffset(this.enemy.width/2-48,this.enemy.height-170);
     this.enemy.setCollideWorldBounds(true);this.enemy.setFlipX(true);this.enemy.setMaxVelocity(720,1050);
     if(level.id===6){this.enemy.body.setAllowGravity(false);this.enemy.y=GROUND-175;}
     this.player.setVisible(false);this.enemy.setVisible(false); // invisible physics bodies; rig visuals follow
     this.heroShadow=this.add.ellipse(this.player.x,GROUND+16,110,20,0x000000,0.4).setDepth(4);
     this.enemyShadow=this.add.ellipse(this.enemy.x,GROUND+16,190,26,0x000000,0.42).setDepth(4);
     this.makeAnims();
     if(this.sheetEnemy){const d=({hydra:345,cerberus:350,centaur:315,mare:320,hind:295,boar:310,'cretan-bull':320,hippolyta:300,medusa:300,minotaur:305,'stymphalian-bird':320,geryon:330,ladon:350} as any)[level.sprite]||305;
       this.enemyVis=this.add.sprite(this.enemy.x,this.enemy.y,'enemySheet',0).setDisplaySize(d,d).setDepth(9);}
     else{this.enemyRig=new Rig(this,'enemyRig','enemy',es,es*0.92,4);this.enemyVis=this.enemyRig.sprite;this.enemyVis.setDepth(9);}
     this.heroVis=this.add.sprite(this.player.x,this.player.y,'heroSheet',0).setDisplaySize(242,242).setDepth(10);
     if(level.id===11){this.makeAnims();if(!this.anims.exists('pegasus-fly'))this.anims.create({key:'pegasus-fly',frames:[0,1,2,3].map(f=>({key:'pegasusSheet',frame:f})),frameRate:7,repeat:-1});
       const peg=this.add.sprite(-160,110,'pegasusSheet',0).setDisplaySize(210,210).setDepth(3).setAlpha(0.92);peg.play('pegasus-fly');
       this.tweens.add({targets:peg,x:W+170,y:80,duration:13000,repeat:-1,repeatDelay:2500,onRepeat:()=>{peg.x=-170;peg.y=110;}});}
     this.physics.add.collider(this.player,platforms);this.physics.add.collider(this.enemy,platforms,undefined,(_e:any,plat:any)=>plat.y>GROUND);
     // projectiles pool
     this.projectiles=this.physics.add.group({defaultKey:'orb',maxSize:24});
     this.physics.add.overlap(this.player,this.projectiles,(_p:any,pr:any)=>{if(!pr.active)return;pr.disableBody(true,true);this.hurtPlayer(this.eDmg,pr.x);});
     this.physics.add.overlap(this.player,this.pickups,(_p:any,pk:any)=>{if(!pk.active)return;const kind=pk.getData('kind');pk.disableBody(true,true);this.collect(kind,pk.x,pk.y);});
     // particles
     this.fx=this.add.particles(0,0,'dot',{speed:{min:60,max:340},lifespan:{min:220,max:620},quantity:0,scale:{start:0.9,end:0},emitting:false});
     this.banner=this.add.text(W/2,110,'',{fontFamily:'Georgia',fontSize:'34px',color:'#ffd24a',fontStyle:'bold',stroke:'#000',strokeThickness:5}).setOrigin(0.5).setAlpha(0).setDepth(20);
     this.stateTxt=this.add.text(W/2,64,'',{fontFamily:'Georgia',fontSize:'17px',color:'#fff',backgroundColor:'rgba(0,0,0,.45)',padding:{x:10,y:4}}).setOrigin(0.5).setDepth(20);
     this.keys=this.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,J,K,L,SHIFT');
     this.input.keyboard!.on('keydown',()=>ac());
     this.input.on('pointerdown',()=>ac());
     this.startAt=this.time.now;
     this.showBanner(`${level.title}\n${level.enemy} — FIGHT!`);
     this.roarFx();
     this.animateRigs(this.time.now,0.016);
     this.pushHud(true);
    }
    roarFx(){sfx.roar();this.roarUntil=this.time.now+850;
      for(let i=0;i<3;i++){const ring=this.add.circle(this.enemy.x,this.enemy.y-60,26,0x000000,0).setStrokeStyle(5,0xffd24a,0.75).setDepth(14);
        this.tweens.add({targets:ring,scale:4.6,alpha:0,delay:i*150,duration:720,ease:'Cubic.easeOut',onComplete:()=>ring.destroy()});}}
    animateRigs(time:number,dt:number){
      const p=this.player,e=this.enemy;
      const pSpeed=Math.abs(p.body.velocity.x), pGround=p.body.blocked.down;
      this.heroPhase+=dt*(pGround&&pSpeed>25?7+pSpeed/26:2.4);
      // --- hero: real sprite-sheet animation + procedural breathing/bob/squash ---
      let hKey='hero-idle',hBob=Math.sin(time/480)*2,hSY=1+Math.sin(time/480)*0.018,hSX=1,hTilt=Math.sin(time/700)*1.2;
      if(pGround&&pSpeed>25){hKey='hero-run';hBob=-Math.abs(Math.sin(this.heroPhase))*6;hSY=1+Math.sin(this.heroPhase*2)*0.02;hTilt=this.facing*3;}
      if(!pGround){hKey='hero-jump';hSY=p.body.velocity.y<0?1.05:0.97;hTilt=this.facing*(p.body.velocity.y<0?-4:5);}
      if(this.blocking){hKey='hero-block';hSY=0.94;hBob=3;}
      if(time<this.dashUntil){hKey='hero-dash';hSX=1.14;hSY=0.9;hTilt=this.facing*10;}
      if(time<this.atkUntil){hKey='hero-attack';hSY=this.atkHeavy?0.95:0.98;hBob=2;}
      if(time<this.hurtUntil){hKey='hero-hurt';hTilt=-this.facing*7;}
      if(this.over&&this.php>0){hKey='hero-victory';hBob=-Math.abs(Math.sin(time/240))*10;hSY=1.02;}
      if(this.over&&this.php<=0){hKey='hero-hurt';}
      if(time-this.landedAt<150&&pGround){const k=1-(time-this.landedAt)/150;hSY*=1-0.13*k;hSX*=1+0.10*k;} // landing squash
      this.heroAnim=this.playAnim(this.heroVis,this.heroAnim,hKey);
      const hv=this.heroVis,hs=242/384;
      hv.setPosition(p.x,p.y-12+hBob);hv.setFlipX(this.facing<0);
      hv.setScale(hs*hSX,hs*hSY);hv.setAngle(this.over&&this.php<=0?p.angle:hTilt);hv.setAlpha(p.alpha);
      // --- enemy ---
      const eSpeed=Math.abs(e.body.velocity.x);
      this.enemyPhase+=dt*(eSpeed>25?6+eSpeed/30:2.1);
      if(this.phase>1&&this.ehp>0&&time>=this.eHurtUntil)this.enemyVis.setTint(0xffc4b2);
      if(this.sheetEnemy){
        let eKey='enemy-idle',eBob=Math.sin(time/430)*2.5,eSY=1+Math.sin(time/430)*0.02,eSX=1,eTilt=Math.sin(time/640)*1.4;
        if(this.eState==='chase'&&eSpeed>25){eKey='enemy-walk';eBob=-Math.abs(Math.sin(this.enemyPhase))*5;eSY=1+Math.sin(this.enemyPhase*2)*0.018;}
        if(this.eState==='telegraph'){eKey='enemy-telegraph';eSY=0.93;eBob=5;eTilt=Math.sin(time/45)*2;} // roar/spit/leap wind-up
        if(this.eState==='attack'){eKey=(charger&&e.body.blocked.down)?'enemy-alt':'enemy-attack';eSY=e.body.blocked.down?0.96:1.03;}
        if(this.eState==='recover'){eKey=ranged?'enemy-telegraph':'enemy-idle';eSY=1+Math.sin(time/130)*0.03;eBob=3;} // panting
        if(this.eState==='stunned'){eKey='enemy-hurt';eTilt=Math.sin(time/110)*6;}
        if(time<this.roarUntil&&this.ehp>0){eKey='enemy-telegraph';eSY=1.05;eBob=-3;}
        if(time<this.eHurtUntil&&this.ehp>0){eKey='enemy-hurt';eTilt=6;}
        if(this.over&&this.ehp<=0){eKey='enemy-defeated';eBob=14;eSY=1;eTilt=0;}
        this.enemyAnim=this.playAnim(this.enemyVis,this.enemyAnim,eKey);
        const ev=this.enemyVis,ed=(({hydra:345,cerberus:350,centaur:315,mare:320,hind:295,boar:310,'cretan-bull':320,hippolyta:300,medusa:300,minotaur:305} as any)[level.sprite]||305)/384;
        ev.setPosition(e.x,e.y-8+eBob);ev.setFlipX(e.flipX);ev.setScale(ed*eSX,ed*eSY);
        ev.setAngle(this.over&&this.ehp<=0?0:e.angle+eTilt*(e.flipX?-1:1));
        ev.setAlpha(this.over&&this.ehp<=0?1:e.alpha);
      }else{
        // no sheet: procedural living rig (breathing, sway, leg-step, squash)
        let ep:RigPose={bend:Math.sin(time/560)*0.03,scaleY:1+Math.sin(time/430)*0.018,legSwing:this.enemyPhase,legAmp:0,headSway:Math.sin(time/640)*3,bobY:0};
        if(this.eState==='chase'){ep.scaleY=0.935;ep.bend=0.10;ep.legAmp=eSpeed>25?8:0;ep.bobY=-Math.abs(Math.sin(this.enemyPhase))*5;ep.headSway=Math.sin(this.enemyPhase*0.7)*5;}
        if(this.eState==='telegraph'){ep.scaleY=0.815;ep.bend=-0.19;ep.bobY=7;ep.headSway=Math.sin(time/45)*2.5;}
        if(this.eState==='attack'){ep.bend=0.34;ep.scaleY=e.body.blocked.down?0.94:1.04;ep.legAmp=3;}
        if(this.eState==='recover'){ep.scaleY=1+Math.sin(time/130)*0.032;ep.bend=0.13;ep.bobY=3;}
        if(this.eState==='stunned'){ep.bend=Math.sin(time/110)*0.20;ep.scaleY=0.95;}
        if(time<this.roarUntil){ep.bend=-0.24;ep.scaleY=1.065;ep.headSway=Math.sin(time/60)*3;}
        if(time<this.eHurtUntil){ep.bend=-0.32;ep.scaleY=0.95;}
        this.enemyRig.draw(ep);
        const ev=this.enemyVis;ev.setPosition(e.x,e.y+ep.bobY);ev.setFlipX(e.flipX);ev.setAngle(e.angle);ev.setAlpha(e.alpha);
      }
      // shadows shrink/fade with height
      const sh=(s:any,b:any)=>{const hgt=Math.max(0,GROUND-(b.y+84));const k=Math.max(0.35,1-hgt/420);
        s.setPosition(b.x,GROUND+16);s.setScale(k,1);s.setAlpha(0.42*k);};
      sh(this.heroShadow,p);sh(this.enemyShadow,e);
    }
    showBanner(t:string){this.banner.setText(t);this.banner.setAlpha(1);this.banner.setScale(0.8);
      this.tweens.add({targets:this.banner,scale:1,duration:220,ease:'Back.easeOut'});
      this.tweens.add({targets:this.banner,alpha:0,delay:1500,duration:500});}
    burst(x:number,y:number,color:number,n=12){this.fx.setParticleTint(color);this.fx.explode(n,x,y);}
    dmgNum(x:number,y:number,txt:string,color='#ffd24a',size='24px'){
      const t=this.add.text(x,y,txt,{fontFamily:'Georgia',fontSize:size,color,fontStyle:'bold',stroke:'#000',strokeThickness:4}).setOrigin(0.5).setDepth(30);
      this.tweens.add({targets:t,y:y-56,alpha:0,duration:750,ease:'Cubic.easeOut',onComplete:()=>t.destroy()});}
    hitStop(ms:number){this.physics.world.timeScale=6;this.time.timeScale=0.12;
      setTimeout(()=>{if(this.physics?.world){this.physics.world.timeScale=1;this.time.timeScale=1;}},ms);}
    collect(kind:string,x:number,y:number){
      if(kind==='gate'){this.gates++;this.score+=400;sfx.roar();this.burst(x,y,0x3fa7d6,36);
        this.showBanner(`🌊 Sluice gate ${this.gates}/3 open!`);this.dmgNum(x,y-30,`CLEAN ${this.gates*33}%`,'#7dd3fc','24px');
        if(this.gates>=3&&!this.objectiveDone){this.objectiveDone=true;this.score+=800;
          this.showBanner('🌊 THE RIVER RUSHES THROUGH!');this.cameras.main.shake(400,0.012);
          this.time.delayedCall(900,()=>this.finish(true));}
        this.pushHud(true);return;}
      if(kind==='heart'){this.php=Math.min(100,this.php+30);this.dmgNum(x,y-20,'+30 ❤','#7dff8a');}
      else{this.apples++;this.coins+=25;this.score+=150;this.dmgNum(x,y-20,'🍎 +150');
        if(level.id===11){if(this.apples>=5){if(this.ehp<=0)this.finish(true);else this.dmgNum(x,y-52,'🍎 5/5 — now subdue Ladon!','#7dff8a','20px');}
          else this.time.delayedCall(2500,()=>{if(!this.over)(this as any).spawnPickup(Phaser.Math.Between(150,810),Phaser.Math.Between(150,360),'apple');});}}
      this.burst(x,y,0xffd24a,14);sfx.pickup();this.pushHud(true);
    }
    pushHud(force=false){
      if(!force&&this.time.now-this.lastHud<120)return;this.lastHud=this.time.now;
      onState({php:Math.ceil(this.php),ehp:Math.ceil(this.ehp),ehpMax:this.ehpMax,stamina:Math.round(this.stamina),score:this.score,coins:this.coins,xp:this.xp,
        apples:this.apples,combo:this.combo,time:Math.floor(this.elapsed),phase:this.phase,enemyState:this.eState,
        px:this.player?this.player.x/W:0.2,ex:this.enemy?this.enemy.x/W:0.8,
        objective:level.id===5?`🌊 Gates ${this.gates}/3 · ⏱ ${Math.max(0,90-Math.floor(this.elapsed))}s`:level.id===11?`🍎 Apples ${Math.min(5,this.apples)}/5${this.ehp<=0?' · Ladon down':''}`:''});
    }
    // ---------- player combat ----------
    attack(heavy:boolean,time:number){
      const cost=heavy?30:8;
      if(time<this.atkCooldownUntil||this.stamina<cost||time<this.hurtUntil)return;
      this.stamina-=cost;
      if(heavy){this.comboStep=0;}
      else{this.comboStep=time<this.comboWindowUntil?(this.comboStep%3)+1:1;}
      const dmg=heavy?26:[0,9,11,17][this.comboStep];
      const range=heavy?400:360, dur=heavy?340:210;
      this.atkUntil=time+dur;this.atkStart=time;this.atkDur=dur;this.atkHeavy=heavy;this.atkCooldownUntil=time+(heavy?520:300);this.comboWindowUntil=time+950;
      heavy?sfx.heavySwing():sfx.swing();
      // slash arc visual in facing direction
      const sx=this.player.x+this.facing*78, sy=this.player.y-18;
      const slash=this.add.arc(sx,sy,heavy?86:68,this.facing>0?-70:110,this.facing>0?70:250,false,heavy?0xff8c2e:0xfff2b0,0.75).setDepth(15);
      slash.setStrokeStyle(heavy?13:9,0xffffff,0.9);
      this.tweens.add({targets:slash,alpha:0,scale:1.35,angle:this.facing*24,duration:170,onComplete:()=>slash.destroy()});
      this.player.setVelocityX(this.facing*(heavy?240:170));
      this.tweens.add({targets:this.player,angle:this.facing*(heavy?9:6),duration:80,yoyo:true,onComplete:()=>this.player.setAngle(0)});
      // aim assist: step into range so attacks connect when reasonably close
      {const adx=this.enemy.x-this.player.x, ady=this.enemy.y-this.player.y;
       if(Math.abs(adx)>MIN_SEP&&Math.abs(adx)<560&&Math.abs(ady)<340){
         this.facing=adx>=0?1:-1;
         this.player.x+=Math.sign(adx)*Math.min(Math.abs(adx)-MIN_SEP,220);
         this.player.setVelocityX(this.facing*300);
         if(ady<-110&&this.player.body.blocked.down)this.player.setVelocityY(-520); // leap up to flying/platform enemy
       }}
      // hitbox check (real arc zone in front of player)
      const dx=this.enemy.x-this.player.x, dy=Math.abs(this.enemy.y-this.player.y);
      if(Math.abs(dx)<range&&dy<330&&this.ehp>0){this.facing=dx>=0?1:-1;
        // Hind/centaur guardian sometimes dodges (level 3 mechanic)
        if(dodger&&this.eState!=='stunned'&&this.eState!=='recover'&&Math.random()<0.16&&time>this.eAtkCdUntil){this.eAtkCdUntil=time+2600;
          this.enemy.setVelocity(-Math.sign(dx)*520,-430);this.dmgNum(this.enemy.x,this.enemy.y-130,'DODGED!','#aee2ff','20px');sfx.dash();return;
        }
        this.hitEnemy(dmg,heavy,time);
      }
    }
    hitEnemy(dmg:number,heavy:boolean,time:number){
      const crit=heavy||this.comboStep===3;
      this.ehp=Math.max(0,this.ehp-dmg);this.hits++;this.combo++;this.maxCombo=Math.max(this.maxCombo,this.combo);
      this.score+=dmg*10+this.combo*5;this.xp+=crit?6:3;this.coins+=crit?4:2;
      this.poise+=heavy?3:1;
      crit?sfx.crit():sfx.hit(); if(crit)sfx.coin();
      this.burst(this.enemy.x,this.enemy.y-30,crit?0xff8c2e:0xffe27a,crit?22:12);
      this.dmgNum(this.enemy.x+Phaser.Math.Between(-25,25),this.enemy.y-125,`${dmg}${crit?' CRIT!':''}`,crit?'#ff9a3c':'#ffd24a',crit?'30px':'23px');
      this.eHurtUntil=time+240;this.enemyVis.setTint(0xff9a8a);this.time.delayedCall(90,()=>{if(this.eState!=='telegraph'){if(this.phase>1&&this.ehp>0)this.enemyVis.setTint(0xffc4b2);else this.enemyVis.clearTint();}});
      this.enemy.setVelocityX(this.facing*(crit?330:190));
      if(crit&&this.ehp>0&&this.eState!=='stunned'&&time>this.staggerCdUntil){this.staggerCdUntil=time+2800;this.setEState('stagger',time,300);this.dmgNum(this.enemy.x,this.enemy.y-150,'STAGGER!','#aee2ff','19px');}
      else if(this.eState==='telegraph')this.poise+=1; // hitting the wind-up builds poise faster
      this.cameras.main.shake(crit?150:70,crit?0.008:0.004);
      if(crit)this.hitStop(55);
      // boss phases
      const frac=this.ehp/this.ehpMax, newPhase=frac<=0.33?3:frac<=0.66?2:1;
      if(newPhase>this.phase&&this.ehp>0){this.phase=newPhase;this.onPhase();}
      // poise break -> stunned (free hits)
      if(this.poise>=6&&this.ehp>0&&this.eState!=='stunned'){this.poise=0;this.setEState('stunned',time,1900);sfx.stun();
        this.dmgNum(this.enemy.x,this.enemy.y-155,'💫 STUNNED!','#aee2ff','26px');this.score+=200;}
      this.pushHud(true);
      if(this.ehp<=0){if(level.id===11&&this.apples<5){this.showBanner(`🍎 Ladon down! Collect ${5-this.apples} more apples!`);
          this.enemy.disableBody(true,false);this.enemyVis.setAlpha(0.35);}
        else this.finish(true);}
    }
    onPhase(){
      this.roarFx();this.cameras.main.shake(320,0.012);this.burst(this.enemy.x,this.enemy.y,0xff4444,34);
      this.showBanner(this.phase===2?`⚠ ${level.enemy} ENRAGED!`:`🔥 FINAL PHASE!`);
      (this as any).spawnPickup(Phaser.Math.Between(180,780),GROUND-70,Math.random()<0.5?'heart':'apple');
    }
    hurtPlayer(dmg:number,fromX:number){
      const time=this.time.now;
      if(this.over||time<this.iframesUntil||time<this.dashUntil)return;
      const dir=this.player.x<fromX?-1:1;
      if(this.blocking&&this.stamina>=12){
        this.stamina-=12;dmg=Math.ceil(dmg*0.25);sfx.block();
        this.burst(this.player.x+this.facing*46,this.player.y-20,0xaee2ff,10);
        this.dmgNum(this.player.x,this.player.y-110,`BLOCKED -${dmg}`,'#aee2ff','19px');
        this.player.setVelocityX(dir*300);this.hitStop(28);
      }else{
        sfx.hurt();this.combo=0;this.hurtUntil=time+260;
        this.burst(this.player.x,this.player.y-20,0xff5555,14);
        this.dmgNum(this.player.x,this.player.y-110,`-${dmg}`,'#ff6b6b','24px');
        this.heroVis.setTint(0xff8f8f);this.time.delayedCall(120,()=>this.heroVis.clearTint());
        this.player.setVelocity(dir*380,-280);this.cameras.main.shake(130,0.007);this.hitStop(45);
      }
      this.php=Math.max(0,this.php-dmg);this.dmgTaken+=dmg;this.iframesUntil=time+650;
      this.pushHud(true);
      if(this.php<=0)this.finish(false);
    }
    setEState(s:string,time:number,dur=0){this.eState=s;this.eStateUntil=time+dur;
      if(s!=='telegraph')this.enemyVis.clearTint();}
    fireProjectile(spread=0){
      const pr=this.projectiles.get(this.enemy.x-Math.sign(this.enemy.x-this.player.x)*60,this.enemy.y-70,'orb');
      if(!pr)return;pr.enableBody(true,pr.x,pr.y,true,true);pr.body.setAllowGravity(false);pr.setDepth(12);
      const ang=Phaser.Math.Angle.Between(pr.x,pr.y,this.player.x,this.player.y-20)+spread;
      const sp=330+this.phase*45;
      pr.setVelocity(Math.cos(ang)*sp,Math.sin(ang)*sp);
      this.tweens.add({targets:pr,scale:1.5,duration:220,yoyo:true,repeat:-1});
      sfx.spit();
    }
    enemyAI(time:number,dt:number){
      const e=this.enemy,p=this.player,dx=p.x-e.x,adx=Math.abs(dx),dy=Math.abs(p.y-e.y);
      const speedMul=1+(this.phase-1)*0.28, spd=level.enemySpeed*speedMul;
      e.setFlipX(dx<0);
      switch(this.eState){
        case 'idle':
          e.setVelocityX(0);
          if(adx<640)this.setEState('chase',time);
          break;
        case 'stagger': // brief interrupt from heavy/crit: slides back, then recovers
          e.setVelocityX(e.body.velocity.x*0.82);
          if(time>this.eStateUntil)this.setEState('recover',time,420);
          break;
        case 'stunned':
          e.setVelocityX(0);e.setAngle(Math.sin(time/90)*5);
          if(time>this.eStateUntil){e.setAngle(0);this.setEState('chase',time);this.eAtkCdUntil=time+500;}
          break;
        case 'telegraph':{ // readable wind-up: flash + shake, player can dodge/block
          e.setVelocityX(0);this.enemyVis.setTint(Math.floor(time/90)%2?0xff8f6b:0xffc9a3);if(Math.random()<0.35)this.burst(e.x-Math.sign(dx)*70,GROUND-6,0xd8b98a,2); // paw scrape; multiplicative tint keeps sprite detail visible
          e.x+=Phaser.Math.Between(-2,2);
          if(time>this.eStateUntil){this.enemyVis.clearTint();this.enemyStrike(time,dx,adx,dy);}
          break;}
        case 'attack':{ // pounce / slam / lunge travels, then recover
          if(charger){ // airborne pounce arc
            if(e.body.blocked.down&&time>this.eStateUntil-420){e.setVelocityX(e.body.velocity.x*0.35);
              this.burst(e.x,GROUND-8,0xd8b98a,10);this.setEState('recover',time,720);}
            else if(e.body.blocked.left||e.body.blocked.right){this.setEState('stunned',time,1600);this.dmgNum(e.x,e.y-150,'💫 CRASHED!','#aee2ff','24px');this.cameras.main.shake(220,0.011);sfx.crit();this.burst(e.x,e.y,0xd8b98a,18);}
            else if(time>this.eStateUntil)this.setEState('recover',time,650);
          }else if(level.mechanic==='slam'){
            if(!e.body.blocked.down)this.slamAir=true;
            else if(this.slamAir){this.slamAir=false;this.cameras.main.shake(300,0.014);sfx.crit();this.burst(e.x,GROUND-10,0xd8b98a,30);
              const ring=this.add.circle(e.x,GROUND-6,30,0x000000,0).setStrokeStyle(7,0xffb35c,0.9).setDepth(13);
              this.tweens.add({targets:ring,scaleX:6.5,scaleY:1.1,alpha:0,duration:420,onComplete:()=>ring.destroy()});
              this.dmgNum(e.x,e.y-150,'💥 SLAM!','#ff9a3c','24px');
              if(p.body.blocked.down&&adx<205)this.hurtPlayer(this.eDmg+4,e.x);
              this.setEState('recover',time,850);}
            else if(time>this.eStateUntil)this.setEState('recover',time,700);
          }else if(time>this.eStateUntil)this.setEState('recover',time,dodger?380:620);
          break;}
        case 'recover':{ // spacing: backstep away after attacking, then re-engage
          const retreatFor=this.phase===3?260:420;
          if(time<this.eStateUntil-retreatFor&&adx<330)e.setVelocityX(-Math.sign(dx||1)*spd*1.15);
          else e.setVelocityX(0);
          if(time>this.eStateUntil){
            // phase 3: sometimes chain straight into another telegraph
            if(this.phase===3&&adx<340&&dy<240&&Math.random()<0.45){this.setEState('telegraph',time,ranged?380:330);this.dmgNum(e.x,e.y-150,'❗','#ff5555','30px');}
            else this.setEState('chase',time);
          }
          break;}
        default:{ // chase
          const atkRange=ranged?430:charger?400:level.mechanic==='slam'?330:190;
          const wantDist=ranged?305:MIN_SEP+12; // stop at attack range, never walk into Hercules' face
          if(adx>wantDist)e.setVelocityX(Math.sign(dx)*spd*(dodger?1.9:1.55));
          else if(adx<MIN_SEP+6)e.setVelocityX(-Math.sign(dx||1)*spd*(ranged?0.95:0.7)); // spacing retreat
          else e.setVelocityX(0);
          // hop onto platforms / leap at player sometimes
          if(e.body.blocked.down&&p.y<e.y-110&&Math.random()<dt*0.7)e.setVelocityY(-640);
          if(dodger&&e.body.blocked.down&&adx>240&&Math.random()<dt*0.55){e.setVelocity(Math.sign(dx)*430,-560);} // hind leap
          if(time>this.eAtkCdUntil&&adx<atkRange&&dy<240){
            this.setEState('telegraph',time,Math.round((ranged?520:charger?(adx<260?380:660):level.mechanic==='slam'?560:430)*(this.phase===3?0.72:this.phase===2?0.86:1))); // phases wind up faster
            this.dmgNum(e.x,e.y-150,'❗','#ff5555','30px');tone(180,120,0.25,'sawtooth',0.08);
          }
        }
      }
      // contact damage only while attacking/charging (fair, dodgeable)
      if((this.eState==='attack')&&adx<MIN_SEP+28&&dy<165)this.hurtPlayer(this.eDmg+(this.phase-1)*3,e.x); // pounce/lunge connects at spacing edge
    }
    enemyStrike(time:number,dx:number,adx:number,dy:number){
      const e=this.enemy;
      this.eAtkCdUntil=time+(ranged?1500:dodger?1050:1350)-(this.phase-1)*220;
      if(ranged){
        // Hydra: 3-way spit; phase 3: 5-way. Others single aimed shot, phase>=2 double.
        const shots=level.id===2?(this.phase===3?[-0.32,-0.16,0,0.16,0.32]:[-0.2,0,0.2]):level.id===6?(this.phase===3?[-0.28,-0.14,0,0.14,0.28]:[-0.18,0,0.18]):(this.phase>=2?[-0.13,0.13]:[0]);
        shots.forEach(s=>this.fireProjectile(s));
        this.setEState('recover',time,520);
      }else if(charger&&adx<285){ // close-range swipe (from spacing distance)
        sfx.swing();const sx=e.x+Math.sign(dx)*95;
        const arc=this.add.arc(sx,e.y-25,74,Math.sign(dx)>0?-75:105,Math.sign(dx)>0?75:255,false,0xffffff,0.7).setDepth(15);
        arc.setStrokeStyle(10,0xffd9a0,0.95);
        this.tweens.add({targets:arc,alpha:0,scale:1.3,duration:180,onComplete:()=>arc.destroy()});
        this.setEState('attack',time,300);
        if(adx<285&&dy<190)this.hurtPlayer(this.eDmg+(this.phase-1)*3,e.x); // swipe reach from spacing distance
      }else if(charger){ // pounce: crouch -> airborne arc at the player
        this.chargeDir=Math.sign(dx)||1;
        e.setVelocity(this.chargeDir*(520+this.phase*65),-455);
        this.setEState('attack',time,860);sfx.roar();
        this.dmgNum(e.x,e.y-150,level.id===1?'POUNCE!':'CHARGE!','#ff9a3c','22px');
      }else if(level.mechanic==='slam'){
        this.slamAir=false;e.setVelocity(Math.sign(dx)*360,-730);sfx.heavySwing();
        this.setEState('attack',time,1500);
      }else{ // dodge/leap lunge
        e.setVelocity(Math.sign(dx)*(level.mechanic==='leap'?540:560),level.mechanic==='leap'?-520:-240);sfx.swing();
        this.setEState('attack',time,level.mechanic==='leap'?760:340);
        if(level.mechanic!=='leap'&&adx<275&&dy<185)this.hurtPlayer(this.eDmg+(this.phase-1)*3,e.x);
      }
    }
    finish(win:boolean){
      if(this.over)return;this.over=true;
      const timeBonus=win?Math.max(0,600-Math.floor(this.elapsed)*5):0;
      this.score+=timeBonus+(win?500:0);this.xp+=win?50:10;
      if(win){sfx.win();this.burst(this.enemy.x,this.enemy.y,0xffd24a,46);this.cameras.main.shake(260,0.01);
        if(this.sheetEnemy){this.enemyVis.clearTint();}else{this.enemyVis.setTint(0x777777);this.tweens.add({targets:this.enemy,alpha:0.2,angle:64,y:this.enemy.y+46,duration:850});}}
      else{sfx.lose();this.tweens.add({targets:this.player,alpha:0.35,angle:-72,duration:850});}
      this.pushHud(true);
      this.time.delayedCall(950,()=>onEnd(win,{time:Math.floor(this.elapsed),score:this.score,coins:this.coins,xp:this.xp,
        apples:this.apples,hits:this.hits,maxCombo:this.maxCombo,damageTaken:this.dmgTaken,
        rank:this.maxCombo>=15||this.score>=4000?'S':this.maxCombo>=10||this.score>=2800?'A':this.maxCombo>=6||this.score>=1800?'B':this.maxCombo>=3||this.score>=900?'C':'D'}));
    }
    update(time:number,delta:number){
     if(controls.paused){if(!this.wasPaused){this.wasPaused=true;this.physics.world.pause();this.tweens.pauseAll();}return;}
     if(this.wasPaused){this.wasPaused=false;this.physics.world.resume();this.tweens.resumeAll();this.startAt+=0;}
     if(this.over){this.animateRigs(time,Math.min(delta,50)/1000);return;}
     const dt=Math.min(delta,50)/1000;this.elapsed+=dt;
     if(level.id===5&&this.elapsed>90&&!this.objectiveDone){this.showBanner('⏱ The day is over — stables still filthy!');this.finish(false);return;}
     if(level.id===6&&this.ehp>0&&this.eState!=='stunned'){
       const baseY=GROUND-175+Math.sin(time/420)*22-(this.eState==='recover'?45:0);
       if(this.eState==='chase'||this.eState==='idle'||this.eState==='recover')this.enemy.setVelocityY((baseY-this.enemy.y)*3.2);
     }
     const p=this.player,k=this.keys;
     const left=k.LEFT.isDown||k.A.isDown||input.left, right=k.RIGHT.isDown||k.D.isDown||input.right;
     const jump=k.UP.isDown||k.W.isDown||input.jump;
     const light=k.SPACE.isDown||k.J.isDown||input.attack;
     const heavy=k.K.isDown||input.heavy;
     const dash=k.L.isDown||k.SHIFT.isDown||input.dash;
     this.blocking=(k.S.isDown||k.DOWN.isDown||input.block)&&p.body.blocked.down&&time>this.atkUntil;
     const grounded=p.body.blocked.down;
     if(grounded){this.jumps=0;this.coyoteUntil=time+105;
       if(this.prevVy>520){this.landedAt=time;this.burst(p.x,p.y+80,0xd8b98a,8);noise(0.08,0.06,500);} // landing dust
     }
     this.prevVy=p.body.velocity.y;
     // run with acceleration feel
     const maxRun=this.blocking?0:345;
     if(time>=this.dashUntil&&time>=this.hurtUntil){
       if(left&&!right){this.facing=-1;p.setVelocityX(Math.max(p.body.velocity.x-2600*dt,-maxRun));}
       else if(right&&!left){this.facing=1;p.setVelocityX(Math.min(p.body.velocity.x+2600*dt,maxRun));}
       else if(grounded)p.setVelocityX(p.body.velocity.x*Math.pow(0.0001,dt)); // snappy stop
     }
     p.setFlipX(this.facing<0);
     // run bob / squash (visual only, body untouched)
     if(grounded&&(left||right))p.setAngle(Math.sin(time/70)*2.2);else if(time>this.atkUntil)p.setAngle(0);
     // jump: buffer + coyote + double jump + variable height
     if(jump&&!this.prevJump)this.jumpBufferUntil=time+130;
     if(time<this.jumpBufferUntil){
       if(grounded||time<this.coyoteUntil){p.setVelocityY(-640);this.jumps=1;this.jumpBufferUntil=0;sfx.jump();this.burst(p.x,p.y+82,0xffffff,6);}
       else if(this.jumps<2&&this.stamina>=10){p.setVelocityY(-580);this.jumps=2;this.jumpBufferUntil=0;this.stamina-=10;sfx.djump();
         this.burst(p.x,p.y+70,0xaee2ff,12);this.tweens.add({targets:p,angle:this.facing*360,duration:340,onComplete:()=>p.setAngle(0)});}
     }
     if(!jump&&p.body.velocity.y<-260)p.setVelocityY(-260); // variable jump height
     // dash / dodge with i-frames
     if(dash&&!this.prevDash&&time>this.dashCdUntil&&this.stamina>=22){
       this.stamina-=22;this.dashUntil=time+210;this.dashCdUntil=time+620;this.iframesUntil=Math.max(this.iframesUntil,time+260);
       p.setVelocity(this.facing*680,Math.min(p.body.velocity.y,0));sfx.dash();
       const ghost=this.add.image(p.x,p.y-12,'heroSheet',1).setDisplaySize(242,242).setFlipX(this.facing<0).setAlpha(0.45).setTint(0xaee2ff).setDepth(5);
       this.tweens.add({targets:ghost,alpha:0,duration:280,onComplete:()=>ghost.destroy()});
     }
     if(time<this.dashUntil)this.burst(p.x,p.y+40,0xaee2ff,2);
     // attacks (edge-triggered so holding doesn't auto-combo)
     if(light&&!this.prevLight)this.attack(false,time);
     if(heavy&&!this.prevHeavy)this.attack(true,time);
     this.prevJump=jump;this.prevLight=light;this.prevHeavy=heavy;this.prevDash=dash;
     // stamina regen (slower while blocking)
     this.stamina=Math.min(100,this.stamina+dt*(this.blocking?7:17));
     if(time>this.comboWindowUntil&&time>this.atkUntil+600){this.combo=0;this.comboStep=0;}
     // block visual
     if(this.blocking&&Math.random()<dt*8)this.burst(p.x+this.facing*48,p.y-16,0xaee2ff,2);
     p.setAlpha(time<this.iframesUntil&&time>=this.dashUntil?(Math.floor(time/70)%2?0.45:0.9):1);
     this.enemyAI(time,dt);
     // --- separation: enemy never overlaps Hercules' face/body (all 12 levels) ---
     if(this.ehp>0){
       const sd=this.enemy.x-p.x, ad=Math.abs(sd);
       if(Math.abs(this.enemy.y-p.y)<190){
         if(ad>=MIN_SEP)this.minDist=Math.min(this.minDist,ad);
         if(ad<MIN_SEP){
           const dir=sd>=0?1:-1, need=MIN_SEP-ad;
           // enemy yields most of the space (backstep), player yields the rest;
           // at a wall the player takes the remainder so distance always holds
           let eMove=need*0.72, pMove=need-eMove;
           const eNew=Phaser.Math.Clamp(this.enemy.x+dir*eMove,70,W-70);
           eMove=Math.abs(eNew-this.enemy.x); pMove=need-eMove;
           this.enemy.x=eNew;
           p.x=Phaser.Math.Clamp(p.x-dir*pMove,46,W-46);
           // kill velocity toward each other so they don't grind/overlap next frame
           if(Math.sign(this.enemy.body.velocity.x)===-dir&&this.eState!=='attack')this.enemy.setVelocityX(0);
           if(Math.sign(p.body.velocity.x)===dir&&time>=this.dashUntil)p.setVelocityX(0);
           this.minDist=Math.min(this.minDist,Math.abs(this.enemy.x-p.x));
         }
       }
     }
     // recycle projectiles
     this.projectiles.getChildren().forEach((pr:any)=>{if(pr.active&&(pr.x<-30||pr.x>W+30||pr.y<-30||pr.y>H+30))pr.disableBody(true,true);});
     this.animateRigs(time,dt);
     this.stateTxt.setText(this.combo>1?`🔥 ${this.combo} COMBO`:'');
     this.pushHud();
    }
   }
   game=new Phaser.Game({type:Phaser.AUTO,parent:ref.current,width:W,height:H,transparent:true,
     scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},
     physics:{default:'arcade',arcade:{gravity:{x:0,y:1250}}},scene:Scene});
   (window as any).__herculesGame=game;
  })();
  return ()=>{destroyed=true;controls.paused=false;game?.destroy(true);};
 },[level.id]);
 return <div ref={ref} className="w-full [&_canvas]:!w-full [&_canvas]:!h-auto rounded-xl overflow-hidden shadow-2xl"/>;
}
