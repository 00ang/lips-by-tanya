/* Shared by the endpoints: settings from the environment, storage, texting. No packages needed. */
const crypto=require('crypto'),Engine=require('../engine.js');
const env=k=>(process.env[k]||'').trim();
const e164=p=>{const d=String(p||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');return /^[2-9]\d{2}[2-9]\d{6}$/.test(d)?'+1'+d:null};
const pretty=p=>'('+p.slice(2,5)+') '+p.slice(5,8)+'-'+p.slice(8);
const kv=()=>({url:env('KV_REST_API_URL')||env('UPSTASH_REDIS_REST_URL'),token:env('KV_REST_API_TOKEN')||env('UPSTASH_REDIS_REST_TOKEN')});
/* Bookings open only when every piece is in place and BOOKING_LIVE is 1. */
const missing=()=>[['storage',kv().url&&kv().token],['TWILIO_ACCOUNT_SID',env('TWILIO_ACCOUNT_SID')],['TWILIO_AUTH_TOKEN',env('TWILIO_AUTH_TOKEN')],['TWILIO_FROM',env('TWILIO_FROM')],['OWNER_PHONE',e164(env('OWNER_PHONE'))],['BOOKING_LIVE',env('BOOKING_LIVE')==='1']].filter(x=>!x[1]).map(x=>x[0]);
const live=()=>!missing().length;

async function redis(...cmd){
  const {url,token}=kv(),r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(cmd)}),j=await r.json();
  if(!r.ok||j.error) throw Error('storage: '+(j.error||r.status)); return j.result;
}
const KEY='lbt:state',VER='lbt:version';
/* Save only if nobody else saved since we read, so two people can never take the same time. */
const CAS="if (redis.call('GET',KEYS[2]) or '0')==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2]) redis.call('INCR',KEYS[2]) return 1 end return 0";
async function change(fn){
  for(let i=0;i<8;i++){
    const [raw,ver]=await redis('MGET',KEY,VER),E=Engine.create(Engine.SETTINGS,raw?JSON.parse(raw):null),now=Engine.local();
    E.S.queue=E.S.queue||[];E.expire(now);E.prune(now);
    const result=fn(E,now);
    for(const m of E.S.out.splice(0)) E.S.queue.push({k:crypto.randomUUID(),to:m.to,body:m.body,id:m.id,tries:0,at:0});
    const next=JSON.stringify(E.S); if(next===raw) return result;
    if(await redis('EVAL',CAS,'2',KEY,VER,String(ver||'0'),next)===1) return result;
    await new Promise(r=>setTimeout(r,20+Math.random()*80*(i+1)));
  }
  throw Error('storage busy');
}
/* One counter per thing we limit; it forgets itself after ttl seconds. */
async function over(name,max,ttl){const k='lbt:n:'+name,n=await redis('INCR',k);if(n===1)await redis('EXPIRE',k,String(ttl));return n>max}
const hash=s=>crypto.createHash('sha256').update(s+env('TWILIO_AUTH_TOKEN')).digest('hex').slice(0,24);

async function sms(to,body){
  const sid=env('TWILIO_ACCOUNT_SID'),from=env('TWILIO_FROM'),f=new URLSearchParams({To:to,Body:body});f.set(from.startsWith('MG')?'MessagingServiceSid':'From',from);
  let r; try{r=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{authorization:'Basic '+Buffer.from(sid+':'+env('TWILIO_AUTH_TOKEN')).toString('base64'),'content-type':'application/x-www-form-urlencoded'},body:f.toString()})}catch{return 'retry'}
  if(r.ok) return 'sent'; const j=await r.json().catch(()=>({})); console.error('text not sent',r.status,j.code); return r.status===429||r.status>=500?'retry':'refused';
}
/* Texts wait in a queue saved with the booking. Each is claimed before sending, so none goes out twice. */
async function flush(){
  for(let round=0;round<3;round++){
    const t=Date.now(),mine=await change(E=>{const l=E.S.queue.filter(m=>t-m.at>12e4&&(!m.wait||t>m.wait)).slice(0,12);l.forEach(m=>{m.at=t});return l.map(m=>({...m,phone:m.to==='owner'?env('OWNER_PHONE'):(E.by(m.id)||{}).phone}))});
    if(!mine.length) return;
    const done={};for(const m of mine){const p=e164(m.phone);done[m.k]=p?await sms(p,m.body):'refused'}
    await change(E=>{for(const m of mine){const i=E.S.queue.findIndex(x=>x.k===m.k);if(i<0)continue;const q=E.S.queue[i];
      if(done[m.k]==='retry'&&++q.tries<6){q.at=0;q.wait=Date.now()+q.tries*6e4;continue}
      E.S.queue.splice(i,1);
      if(done[m.k]!=='sent'&&m.to==='client'){const a=E.by(m.id);if(a&&!a.unreached){a.unreached=1;E.S.out.push({to:'owner',id:a.id,body:'Could not text '+a.name+' (#'+a.id+'). Please call '+a.phone+'.'})}}}});
  }
}
/* Proof that a message really came from Twilio. */
function fromTwilio(req,body){
  const url='https://'+(req.headers['x-forwarded-host']||req.headers.host)+req.url,data=url+Object.keys(body).sort().map(k=>k+body[k]).join('');
  const want=Buffer.from(crypto.createHmac('sha1',env('TWILIO_AUTH_TOKEN')).update(data,'utf8').digest('base64')),got=Buffer.from(String(req.headers['x-twilio-signature']||''));
  return want.length===got.length&&crypto.timingSafeEqual(want,got);
}
const json=(res,code,o)=>{res.statusCode=code;res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(JSON.stringify(o))};
const guard=f=>async(req,res)=>{try{await f(req,res)}catch(e){console.error(e.message);if(!res.writableEnded)json(res,503,{ok:false,why:'down'})}};
module.exports={Engine,env,e164,pretty,missing,live,redis,change,over,hash,flush,fromTwilio,json,guard,crypto};
