import {Hono} from 'hono';
import {cors} from 'hono/cors';
type Bindings={KV?:KVNamespace;AI?:any};
const app=new Hono<{Bindings:Bindings}>();
app.use('*',cors());
const HINTS:Record<number,string>={1:'Dodge the lion, then strike its flank.',2:'Keep moving — never stand between the heads.',3:'Use speed, not strength, against the guardian.',12:'Cerberus hits hard. Jump, strike, retreat.'};
let memProgress:any={unlocked:1,completed:[]};
let memBoard:any[]=[{name:'Hercules',completed:12},{name:'Achilles',completed:9}];
app.get('/',c=>c.json({ok:true,service:'hercules-backend'}));
app.get('/progress',async c=>{const v=await c.env.KV?.get('progress');return c.json(v?JSON.parse(v):memProgress);});
app.post('/progress',async c=>{const body=await c.req.json().catch(()=>({}));memProgress=body;await c.env.KV?.put('progress',JSON.stringify(body));return c.json({ok:true,progress:body});});
app.get('/leaderboard',async c=>{const v=await c.env.KV?.get('leaderboard');return c.json(v?JSON.parse(v):memBoard);});
app.post('/leaderboard',async c=>{const b=await c.req.json().catch(()=>({}));if(b.name)memBoard.push({name:String(b.name).slice(0,30),completed:Number(b.completed)||0});memBoard.sort((a,b)=>b.completed-a.completed);await c.env.KV?.put('leaderboard',JSON.stringify(memBoard));return c.json(memBoard);});
app.post('/ai/guide',async c=>{
 const {level=1}=await c.req.json().catch(()=>({level:1}));
 if(c.env.AI){try{const r=await c.env.AI.run('@cf/meta/llama-3.1-8b-instruct',{messages:[{role:'system',content:'You are Athena, goddess of wisdom. Give one short hint (max 25 words) for a Hercules game level.'},{role:'user',content:`Level ${level} of the Twelve Labors.`}]});
   if(r?.response)return c.json({hint:r.response,source:'workers-ai'});}catch{}}
 return c.json({hint:HINTS[level]||'Strike, dodge, and do not let it corner you.',source:'fallback'});
});
export default app;
