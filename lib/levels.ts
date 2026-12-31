export type Mechanic='charge'|'spit'|'dodge'|'slam'|'leap';
export type Level={id:number;title:string;enemy:string;sprite:string;env:string;enemyHp:number;enemySpeed:number;damage:number;story:string;mechanic:Mechanic;mechanicLabel:string;hint:string};
const L=(id:number,title:string,enemy:string,sprite:string,hp:number,sp:number,dmg:number,mechanic:Mechanic,mechanicLabel:string,story:string,hint:string):Level=>({id,title,enemy,sprite,env:`/assets/env/level${id}.png`,enemyHp:hp,enemySpeed:sp,damage:dmg,story,mechanic,mechanicLabel,hint});
export const LEVELS:Level[]=[
L(1,'The Nemean Lion','Nemean Lion','lion',100,55,8,'charge','Pounce & swipe','Its hide turns every blade. Strike, dodge, strike again.','Watch the crouch — that is the pounce telegraph. Dash through it or jump over, then hit the lion while it recovers. If it crashes into the arena edge it staggers: free hits!'),
L(2,'The Lernaean Hydra','Hydra','hydra',150,45,10,'spit','Venom spit','Many heads, one heart. Keep moving.','The Hydra spits in a 3-way spread, 5-way in its final phase. Keep moving, double-jump over venom, strike between volleys.'),
L(3,'The Ceryneian Hind','Ceryneian Hind','hind',130,95,7,'dodge','Swift & dodging','Catch the golden-antlered hind, sacred to Artemis, alive and unharmed.','The hind is blindingly fast and dodges frontal swings. Corner it, break its poise with heavy attacks to stun it, then wear it down to capture it.'),
L(4,'The Erymanthian Boar','Erymanthian Boar','boar',180,70,12,'charge','Tusk charge','Drive the great boar down from the snowy Erymanthus.','It scrapes the snow, then charges tusks-first. Jump the charge — a wall crash stuns it. Block cuts its damage to a quarter.'),
L(5,'The Augean Stables','Minotaur Guardian','minotaur',200,55,12,'slam','River diversion','Clean thirty years of filth in a single day: divert the river through the stables.','Objective: open all 3 sluice gates (glowing wheels) before the 90s timer ends while the minotaur guardian tries to stop you. Be airborne when it slams.'),
L(6,'The Stymphalian Birds','Stymphalian Bird','stymphalian-bird',190,75,13,'spit','Bronze feather volley','Scatter the man-eating bronze-feathered birds of Lake Stymphalia.','It flies and rains 3-feather volleys. Double-jump to reach it, dash through feathers, punish it when it swoops low to recover.'),
L(7,'The Cretan Bull','Cretan Bull','cretan-bull',230,75,14,'charge','Bull charge','Subdue the bull of Crete.','It paws the ground, then charges. Jump the charge — a wall crash leaves it stunned.'),
L(8,'The Mares of Diomedes','Mare of Diomedes','mare',240,95,14,'dodge','Gallop, rear & bite','Tame the man-eating mares of King Diomedes.','The mare gallops, rears and bites, dodging frontal swings. Heavy attacks build poise; break it to stun, then combo.'),
L(9,'Belt of Hippolyta','Hippolyta, Amazon Queen','hippolyta',260,85,15,'spit','Arrow volley','Win the war-belt of Hippolyta, queen of the Amazons.','Hippolyta keeps her distance and looses arrow volleys — double arrows from phase 2. Use platforms to change the angle, drop in with heavy attacks.'),
L(10,'Cattle of Geryon','Geryon, Three-Bodied Giant','geryon',300,60,16,'slam','Ground slam','Steal the red cattle of three-bodied Geryon from the far western island.','Three-bodied Geryon slams the earth — be airborne on landing. Big slam, big recovery: heavy + 3-hit combo after each landing.'),
L(11,'Golden Apples','Ladon, Hundred-Headed Dragon','ladon',280,85,15,'spit','Dragonfire spit','Steal golden apples from the garden of the Hesperides, guarded by Ladon the dragon. Pegasus circles above.','Objective: collect 5 golden apples AND subdue Ladon. It spits dragonfire in spreads — dash through, strike between volleys; apples respawn on the platforms.'),
L(12,'Cerberus','Cerberus','cerberus',400,70,20,'spit','Hellfire spit','Bring the hound of Hades into the light.','Three heads, heavy spit, enraged final phase. Block, dash through shots, never stand still.'),
];
export type Progress={unlocked:number;completed:number[];stars:Record<number,number>;scores:Record<number,number>;coins:number;xp:number};
export const emptyProgress=():Progress=>({unlocked:1,completed:[],stars:{},scores:{},coins:0,xp:0});
export const loadProgress=():Progress=>{try{const p=JSON.parse(localStorage.getItem('hercules-progress')||'{}');return{...emptyProgress(),...p,stars:p.stars||{},scores:p.scores||{}};}catch{return emptyProgress();}};
export const saveProgress=(p:Progress)=>{try{localStorage.setItem('hercules-progress',JSON.stringify(p));}catch{}};
export type Difficulty='easy'|'normal'|'hard';
export type Settings={music:number;sfx:number;muted:boolean;difficulty:Difficulty};
export const defaultSettings=():Settings=>({music:0.5,sfx:0.8,muted:false,difficulty:'normal'});
export const loadSettings=():Settings=>{try{return{...defaultSettings(),...JSON.parse(localStorage.getItem('hercules-settings')||'{}')};}catch{return defaultSettings();}};
export const saveSettings=(s:Settings)=>{try{localStorage.setItem('hercules-settings',JSON.stringify(s));}catch{}};
export const DIFF:Record<Difficulty,{hp:number;dmg:number;label:string}>={easy:{hp:0.75,dmg:0.7,label:'Easy'},normal:{hp:1,dmg:1,label:'Normal'},hard:{hp:1.35,dmg:1.4,label:'Hard'}};
export const rankFor=(combo:number,score=0):string=>combo>=15||score>=4000?'S':combo>=10||score>=2800?'A':combo>=6||score>=1800?'B':combo>=3||score>=900?'C':'D';
