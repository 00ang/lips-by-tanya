/* Once a day: ends stale holds and retries any text that did not go out. Every visit to the site does this too. */
const C=require('./_core.js');
module.exports=C.guard(async(req,res)=>{
  const s=C.env('CRON_SECRET');if(!s||req.headers.authorization!=='Bearer '+s) return C.json(res,401,{ok:false});
  if(C.live()){await C.change(()=>{});await C.flush()} C.json(res,200,{ok:true,live:C.live(),missing:C.missing()});
});
