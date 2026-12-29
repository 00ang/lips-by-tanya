/* Stand-ins for storage and Twilio, so the real endpoints can be tested without sending a text. */
const db=new Map();const sent=[];const mode={twilio:'ok'};
Object.assign(process.env,{KV_REST_API_URL:'https://kv.test',KV_REST_API_TOKEN:'k',TWILIO_ACCOUNT_SID:'ACx',TWILIO_AUTH_TOKEN:'secret',TWILIO_FROM:'+18475550199',OWNER_PHONE:'847-555-2345',BOOKING_LIVE:'1',CRON_SECRET:'c'});
const real=global.fetch;
global.fetch=async(u,o)=>{u=String(u);const R=(s,j)=>({ok:s<400,status:s,json:async()=>j});
  if(u.startsWith('https://kv.test')){await new Promise(r=>setTimeout(r,Math.random()*6));const c=JSON.parse(o.body);let v;
    if(c[0]==='MGET')v=c.slice(1).map(k=>db.get(k)??null);else if(c[0]==='INCR'){v=+(db.get(c[1])||0)+1;db.set(c[1],String(v))}else if(c[0]==='EXPIRE')v=1;
    else if(c[0]==='EVAL'){if((db.get(c[4])||'0')===c[5]){db.set(c[3],c[6]);db.set(c[4],String(+(db.get(c[4])||0)+1));v=1}else v=0}else throw Error(c[0]);return R(200,{result:v})}
  if(u.startsWith('https://api.twilio.com')){const f=new URLSearchParams(o.body);if(mode.twilio==='down')return R(500,{});if(mode.twilio==='refuse'&&f.get('To')!=='+18475552345')return R(400,{code:21610});sent.push({to:f.get('To'),body:f.get('Body')});return R(201,{sid:'SM'})}
  return real(u,o)};
module.exports={db,sent,mode,state:()=>JSON.parse(db.get('lbt:state')||'{}')};
