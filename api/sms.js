/* Twilio calls this for every text that comes in. Tanya's number runs the book; anyone else is a client. */
const C=require('./_core.js');
module.exports=C.guard(async(req,res)=>{
  const b=req.body&&typeof req.body==='object'?req.body:{};
  if(req.method!=='POST'||!C.env('TWILIO_AUTH_TOKEN')||!C.fromTwilio(req,b)) return C.json(res,403,{ok:false});
  const done=()=>{res.statusCode=200;res.setHeader('content-type','text/xml');res.end('<Response/>')};
  if(!C.live()) return done();
  const from=C.e164(b.From),text=String(b.Body||'').slice(0,480),word=text.trim().toUpperCase().replace(/[.!]/g,'');
  if(!from) return done();
  await C.change((E,now)=>{
    const S=E.S;S.sids=S.sids||[];S.stops=S.stops||[];if(S.sids.includes(b.MessageSid))return;S.sids=[...S.sids.slice(-60),b.MessageSid];
    if(from===C.e164(C.env('OWNER_PHONE'))) return E.owner(text,now);
    const own=S.appts.filter(a=>a.phone===C.pretty(from)),a=own.filter(a=>['offered','pending','confirmed'].includes(a.status)).sort((x,y)=>x.start-y.start)[0]||own.pop();
    /* Twilio itself answers STOP, START and HELP and blocks the number, so those get no second reply from us. */
    if(/^(STOP|STOPALL|UNSUBSCRIBE|END|QUIT|REVOKE|OPTOUT)$/.test(word)){if(!S.stops.includes(from))S.stops.push(from);if(a)E.client(a.id,'STOP',now);S.out=S.out.filter(m=>m.to!=='client');return}
    if(/^(START|UNSTOP)$/.test(word)){S.stops=S.stops.filter(p=>p!==from);if(a)delete a.stop;return}
    if(/^(HELP|INFO)$/.test(word)||!a) return;
    E.client(a.id,text,now);
  });
  await C.flush(); done();
});
