/* GET: open times, and nothing about who holds the others. POST: ask for one. */
const C=require('./_core.js');
module.exports=C.guard(async(req,res)=>{
  if(!C.live()) return C.json(res,req.method==='GET'?200:409,{live:false});
  if(req.method==='GET'){
    const open=await C.change((E,now)=>{const o={},t=C.Engine.dayOf(now);for(const a of E.cfg.areas){o[a]={};for(let i=0;i<21;i++){const s=E.slots(t+i,'consult',a,now);if(s.length)o[a][t+i]=s}}return o});
    await C.flush().catch(()=>{}); return C.json(res,200,{live:true,today:C.Engine.dayOf(C.Engine.local()),open});
  }
  if(req.method!=='POST') return C.json(res,405,{ok:false});
  const b=req.body&&typeof req.body==='object'?req.body:{},name=String(b.name||'').replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,60),note=String(b.note||'').replace(/[\u0000-\u001f]/g,' ').replace(/https?:\S+|www\.\S+/gi,'').trim().slice(0,140),phone=C.e164(b.phone),start=Number(b.start);
  if(b.website) return C.json(res,200,{ok:true});            /* a field people never see; only bots fill it */
  if(!name) return C.json(res,400,{ok:false,why:'name'}); if(!phone) return C.json(res,400,{ok:false,why:'phone'}); if(b.consent!==true) return C.json(res,400,{ok:false,why:'consent'});
  if(!Number.isInteger(start)||!C.Engine.SETTINGS.areas.includes(b.area)) return C.json(res,400,{ok:false,why:'taken'});
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'?').split(',')[0].trim();
  if(await C.over('ip:'+C.hash(ip),8,3600)||await C.over('ph:'+C.hash(phone),4,86400)||await C.over('all',60,86400)) return C.json(res,429,{ok:false,why:'many'});
  const token=C.crypto.randomBytes(18).toString('base64url');
  const out=await C.change((E,now)=>{
    if((E.S.stops||[]).includes(phone)) return {ok:false,why:'stopped'};
    if(phone===C.e164(C.env('OWNER_PHONE'))) return {ok:false,why:'phone'};
    if(E.S.appts.some(a=>a.phone===C.pretty(phone)&&['pending','offered','confirmed'].includes(a.status)&&a.start>now)) return {ok:false,why:'already'};
    const r=E.request({service:'consult',start,area:b.area,name,phone:C.pretty(phone),note},now); if(r.ok){r.appt.token=token;r.appt.consent=new Date().toISOString()} return {ok:r.ok,why:r.why};
  });
  if(out.ok) await C.flush().catch(e=>console.error(e.message));   /* the booking is saved either way; unsent texts retry */
  C.json(res,out.ok?200:409,out.ok?{ok:true,token}:out);
});
