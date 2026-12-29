/* The page checks here so the lips can light up. The token is a long random key only that visitor holds. */
const C=require('./_core.js');
module.exports=C.guard(async(req,res)=>{
  if(!C.live()) return C.json(res,404,{ok:false});
  const post=req.method==='POST',t=String((post?(req.body||{}).token:new URL(req.url,'https://x').searchParams.get('t'))||'');
  if(t.length!==24) return C.json(res,404,{ok:false});
  const a=await C.change((E,now)=>{const a=E.S.appts.find(a=>a.token===t);if(!a)return null;const w=(req.body||{}).answer;if(post&&a.status==='offered'&&(w==='yes'||w==='no'))E.client(a.id,w,now);return {status:a.status,start:a.start,was:a.was,area:a.area}});
  if(post) await C.flush();
  C.json(res,a?200:404,a||{ok:false});
});
