/* Lips by Tanya: scheduling engine. No DOM, no network. Times are minutes on a local-day grid.
   The demo calls it from the page; a live version calls the same functions from the SMS webhook. */
(function(root){
const DAY=1440, DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayNum=(y,m,d)=>Math.round(Date.UTC(y,m,d)/864e5);
const fromDate=d=>dayNum(d.getFullYear(),d.getMonth(),d.getDate())*DAY+d.getHours()*60+d.getMinutes();
const dayOf=t=>Math.floor(t/DAY), minOf=t=>((t%DAY)+DAY)%DAY, parts=n=>{const d=new Date(n*864e5);return{y:d.getUTCFullYear(),m:d.getUTCMonth(),d:d.getUTCDate(),w:d.getUTCDay()}};
const fmtT=t=>{const m=minOf(t),h=Math.floor(m/60);return (h%12||12)+':'+String(m%60).padStart(2,'0')+(h<12?' AM':' PM')};
const fmtD=n=>{const p=parts(n);return DN[p.w]+' '+MN[p.m]+' '+p.d};
const fmt=t=>fmtD(dayOf(t))+', '+fmtT(t);
const ACTIVE=['pending','confirmed','offered'];

function create(cfg,saved){
  const S=Object.assign({appts:[],blocks:[],hours:{},week:{},next:21,out:[]},saved||{});
  const send=(to,body,id)=>{const a=S.appts.find(x=>x.id===id);if(to==='client'&&a&&a.stop===2)return;S.out.push({to,body,id});if(to==='client'&&a&&a.stop===1)a.stop=2};
  const by=id=>S.appts.find(a=>a.id===id);
  const svc=id=>cfg.services.find(s=>s.id===id);
  const first=a=>a.name.split(' ')[0];
  const hoursFor=n=>{const w=parts(n).w;return n in S.hours?S.hours[n]:w in S.week?S.week[w]:(cfg.hours[w]||null)};
  const gap=(a,b)=>a===b?cfg.buffer:cfg.travel;

  /* Why a slot cannot be used, or null when it is free. */
  function conflict(start,mins,area,ignore,now){
    const end=start+mins,h=hoursFor(dayOf(start));
    if(now!=null&&start<now) return {why:'past'};
    if(!h) return {why:'closed'};
    if(minOf(start)<h[0]||minOf(start)+mins>h[1]) return {why:'hours',h};
    const b=S.blocks.find(b=>start<b.end&&end>b.start); if(b) return {why:'off'};
    const a=S.appts.find(a=>a.id!==ignore&&ACTIVE.includes(a.status)&&start<a.end+gap(a.area,area)&&end+gap(a.area,area)>a.start);
    return a?{why:'appt',a}:null;
  }
  function slots(n,service,area,now){
    const s=svc(service),h=hoursFor(n),out=[]; if(!s||!h) return out;
    for(let m=h[0];m+s.mins<=h[1];m+=cfg.step){const t=n*DAY+m; if(t>=now+cfg.notice&&!conflict(t,s.mins,area,null,now)) out.push(t)}
    return out;
  }
  function near(start,a,now,k){
    const c=[]; for(let i=0;i<14&&c.length<k;i++) for(const t of slots(dayOf(start)+i,a.service,a.area,now)) c.push(t);
    return c.sort((x,y)=>Math.abs(x-start)-Math.abs(y-start)).slice(0,k).sort((x,y)=>x-y);
  }
  function around(a){
    const d=S.appts.filter(x=>x.id!==a.id&&ACTIVE.includes(x.status)&&dayOf(x.start)===dayOf(a.start)).sort((x,y)=>x.start-y.start);
    const p=d.filter(x=>x.start<a.start).pop(),q=d.find(x=>x.start>a.start);
    const line=(l,x)=>l+': '+first(x)+', '+fmtT(x.start)+' '+x.area+(x.status==='confirmed'?'':' (not confirmed)');
    if(!p&&!q) return 'Nothing else that day.';
    return [p&&line('Before',p),q&&line('After',q)].filter(Boolean).join('\n');
  }
  const whyText=(c,t)=>c.why==='past'?'That time has passed.':c.why==='closed'?'You are closed '+fmtD(dayOf(t))+'.':c.why==='hours'?'That is outside your hours ('+fmtT(c.h[0])+' to '+fmtT(c.h[1])+').':c.why==='off'?'You blocked that time off.':'Too close to '+first(c.a)+' at '+fmtT(c.a.start)+' in '+c.a.area+'.';

  function request(r,now){
    const s=svc(r.service); if(!s) return {ok:false,why:'service'};
    if(!slots(dayOf(r.start),r.service,r.area,now).includes(r.start)) return {ok:false,why:'taken'};
    const a={id:S.next++,service:s.id,mins:s.mins,start:r.start,end:r.start+s.mins,area:r.area,name:r.name.trim(),phone:r.phone,note:(r.note||'').trim(),status:'pending',at:now};
    S.appts.push(a);
    send('owner','New request #'+a.id+'\n'+a.name+', '+a.phone+'\n'+s.name+', '+s.mins+' min\n'+fmt(a.start)+', '+a.area+(a.note?'\n"'+a.note+'"':'')+'\n\n'+around(a)+'\n\nReply YES, NO, or a different time like 3:30',a.id);
    send('client','Lips by Tanya: got it, '+first(a)+'. '+fmt(a.start)+' in '+a.area+' is held for you. Tanya will text to confirm. Reply STOP to opt out.',a.id);
    return {ok:true,appt:a};
  }
  function confirm(a,now){
    const c=conflict(a.start,a.mins,a.area,a.id,now);
    if(c) return send('owner','#'+a.id+' not confirmed. '+whyText(c,a.start)+' Reply with a different time, or NO.',a.id);
    a.status='confirmed';
    send('owner','Confirmed. '+first(a)+', '+fmt(a.start)+', '+a.area+'. They have been told.',a.id);
    send('client','Lips by Tanya: you are confirmed for '+fmt(a.start)+' in '+a.area+'. She will text you the address. Reply CANCEL if you cannot make it.',a.id);
  }
  function parseDay(s,now){
    const today=dayOf(now); let m;
    if(/\bTODAY\b/.test(s)) return today; if(/\bTOMORROW\b/.test(s)) return today+1;
    if(m=s.match(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+(\d{1,2})\b/)){const mi=MN.findIndex(x=>x.toUpperCase()===m[1]),p=parts(today);let n=dayNum(p.y,mi,+m[2]);if(parts(n).m!==mi)return null;if(n<today)n=dayNum(p.y+1,mi,+m[2]);return n}
    if(m=s.match(/\b(SUN|MON|TUE|WED|THU|FRI|SAT)[A-Z]*\b/)){const w=DN.findIndex(x=>x.toUpperCase()===m[1]);return today+((w-parts(today).w+7)%7||7)}
    return null;
  }
  const strip=s=>s.replace(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{1,2}\b/,' ');
  /* "3:30", "3pm", "11": with no am/pm, 7 to 11 is morning and the rest is afternoon. */
  const TM=/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\b/g;
  function times(s){const o=[];for(const m of strip(s).matchAll(TM)){let h=+m[1],n=+(m[2]||0);if(h<1||h>12||n>59)continue;h%=12;if(m[3]==='PM'||(!m[3]&&(h===0||h<7)))h+=12;o.push(h*60+n)}return o}

  function owner(text,now){
    expire(now);
    let s=text.trim().toUpperCase().replace(/[.!,]/g,' ').replace(/\s+/g,' ').trim(); const say=b=>send('owner',b);
    if(!s) return;
    if(/^(HELP|\?|COMMANDS)$/.test(s)) return say('YES or NO: answer a request\n3:30 or FRI 3:30: offer another time\nTODAY, WEEK: see your book\nPENDING: who is waiting\nOFF FRI or OFF FRI 1-3: block time\nOPEN SUN 10-4: open one day\nHOURS TUE-SAT 10-6: set your usual week\nCANCEL 22: cancel one');
    const book=(from,to,empty)=>{const l=S.appts.filter(a=>ACTIVE.includes(a.status)&&a.start>=Math.max(from*DAY,from===dayOf(now)?from*DAY:0)&&a.start<to*DAY).sort((a,b)=>a.start-b.start);
      if(!l.length) return say(empty); let d=null; say(l.map(a=>{const n=dayOf(a.start),h=n!==d?(d===null?'':'\n')+fmtD(n)+'\n':'';d=n;return h+fmtT(a.start)+' '+first(a)+', '+a.area+' #'+a.id+(a.status==='confirmed'?'':a.status==='pending'?' (needs your yes)':' (waiting on them)')}).join('\n'))};
    const td=dayOf(now);
    if(s==='TODAY') return book(td,td+1,'Nothing booked today.');
    if(s==='TOMORROW') return book(td+1,td+2,'Nothing booked tomorrow.');
    if(/^(WEEK|LIST|BOOK|SCHEDULE)$/.test(s)) return book(td,td+7,'Nothing booked in the next 7 days.');
    const pend=()=>S.appts.filter(a=>a.status==='pending').sort((a,b)=>a.start-b.start);
    const list=l=>l.map(a=>'#'+a.id+' '+first(a)+', '+fmt(a.start)).join('\n');
    if(s==='PENDING') return say(pend().length?'Waiting on you:\n'+list(pend()):'No one is waiting on you.');
    let m;
    /* The usual week: HOURS shows it, HOURS TUE-SAT 10-6 sets it, HOURS MON OFF closes a day. */
    if(m=s.match(/^HOURS\b(.*)$/)){
      const D='SUN|MON|TUE|WED|THU|FRI|SAT',ix=x=>DN.findIndex(d=>d.toUpperCase()===x),show=()=>[1,2,3,4,5,6,0].map(w=>{const h=w in S.week?S.week[w]:cfg.hours[w];return DN[w]+' '+(h?fmtT(h[0])+' to '+fmtT(h[1]):'closed')}).join('\n');
      if(!m[1].trim()) return say('Your usual week:\n'+show());
      const d=m[1].match(new RegExp('^ ('+D+')[A-Z]*(?: ?- ?('+D+')[A-Z]*)?(.*)$')),t=d?times(d[3]):[],off=d&&/^ (OFF|CLOSED)$/.test(d[3]);
      if(!d||(!off&&(t.length!==2||t[1]<=t[0]))) return say('Try HOURS TUE-SAT 10-6 or HOURS MON OFF.');
      let w=ix(d[1]);const end=d[2]?ix(d[2]):w;for(let i=0;i<7;i++){S.week[w]=off?null:[t[0],t[1]];if(w===end)break;w=(w+1)%7}
      return say('Saved. Your usual week:\n'+show()+'\nAppointments already booked stay booked.');
    }
    if(m=s.match(/^(OFF|BLOCK|OPEN)\b(.*)$/)){
      const n=parseDay(m[2],now),t=times(m[2]),ex=m[1]==='OPEN'?'OPEN SUN 10-4':'OFF FRI or OFF FRI 1-3';
      if(n===null||t.length===1||(m[1]==='OPEN'&&!t.length)) return say('Which '+(n===null?'day':'hours')+'? Try '+ex+'.');
      if(t.length&&t[1]<=t[0]) return say('Those hours end before they start. Try '+ex+'.');
      if(m[1]==='OPEN'){S.hours[n]=[t[0],t[1]];S.blocks=S.blocks.filter(b=>dayOf(b.start)!==n);return say('Open '+fmtD(n)+', '+fmtT(t[0])+' to '+fmtT(t[1])+'. The site shows it now.')}
      const b={start:n*DAY+(t[0]||0),end:n*DAY+(t.length?t[1]:DAY)}; S.blocks.push(b);
      const hit=S.appts.filter(a=>ACTIVE.includes(a.status)&&a.start<b.end&&a.end>b.start);
      return say('Blocked '+fmtD(n)+(t.length?', '+fmtT(t[0])+' to '+fmtT(t[1]):', all day')+'. No one can request it.'+(hit.length?'\n\nStill booked in that time:\n'+list(hit)+'\nReply CANCEL and the number to cancel one.':''));
    }
    /* Everything left is about one appointment. IDs start at 21 so they never read as a clock time. */
    let a=null; const im=s.match(/(?<![:\d])#?\b(\d{2,4})\b(?!:|\s*(?:AM|PM))/); 
    if(im&&+im[1]>12&&!/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+$/.test(s.slice(0,im.index))){a=by(+im[1]);if(!a)return say('I do not have a #'+im[1]+'. Reply PENDING or WEEK to see numbers.');s=(s.slice(0,im.index)+s.slice(im.index+im[0].length)).replace(/\s+/g,' ').trim()}
    const yes=/^(YES|Y|YEP|YEAH|OK|OKAY|CONFIRM|SURE)$/.test(s),no=/^(NO|N|NOPE|DECLINE)$/.test(s),can=/^CANCEL$/.test(s);
    const cmd=s.replace(/^(NO|MOVE|OFFER|YES)\s+/,''),tm=times(cmd),
      left=strip(cmd).replace(/\b(SUN|MON|TUE|WED|THU|FRI|SAT)[A-Z]*\b|\bTODAY\b|\bTOMORROW\b|\bAT\b|\bON\b/g,' ').replace(TM,' ').trim(),move=tm.length===1&&!left;
    if(can&&!a) return say('Which one? Reply CANCEL and the number. WEEK shows them.');
    if(!yes&&!no&&!can&&!move) return say('I did not catch that. Reply HELP for the list.');
    if(!a){const p=pend(); if(!p.length) return say('No one is waiting on you.'); if(p.length>1) return say('Which one?\n'+list(p)+'\n\nReply like '+(yes?'YES ':no?'NO ':'')+p[0].id+(move?' '+text.trim():'')); a=p[0]}
    if(!ACTIVE.includes(a.status)) return say('#'+a.id+' is already '+a.status+'.');
    if(can||(no&&a.status!=='pending')){a.status='cancelled';say('Cancelled #'+a.id+', '+first(a)+'. The time is open again and they have been told.');return send('client','Tanya had to cancel '+fmt(a.start)+'. You can pick another time on the site.',a.id)}
    if(no){a.status='declined';say('Declined #'+a.id+'. The time is open again and they have been told.');return send('client','Tanya cannot do '+fmt(a.start)+'. You can pick another time on the site.',a.id)}
    if(yes){if(a.status==='confirmed')return say('#'+a.id+' is already confirmed.');if(a.status==='offered')return say('#'+a.id+' is waiting on '+first(a)+' to accept your time.');return confirm(a,now)}
    const pd=parseDay(cmd,now),n=pd===null?dayOf(a.start):pd,t=n*DAY+tm[0];
    if(t===a.start&&a.status==='pending') return confirm(a,now);
    const c=conflict(t,a.mins,a.area,a.id,now);
    if(c){const f=near(t,a,now,3);return say(whyText(c,t)+(f.length?'\nOpen near that: '+f.map(fmt).join('; ')+'.':''))}
    a.was=a.start;a.start=t;a.end=t+a.mins;a.status='offered';a.at=now;
    say('Offered '+first(a)+' '+fmt(t)+'. It is held while they answer.');
    send('client','Tanya can do '+fmt(t)+' in '+a.area+' instead of '+fmt(a.was)+'. Reply YES to take it or NO to pass.',a.id);
  }
  function client(id,text,now){
    expire(now);
    const a=by(id),s=text.trim().toUpperCase().replace(/[.!]/g,''); if(!a||!s) return;
    const say=b=>send('client',b,id);
    if(/^(STOP|UNSUBSCRIBE)$/.test(s)){a.stop=1;send('owner',first(a)+' (#'+id+') opted out of texts. Call '+a.phone+' about this one.',id);return say('You will not get any more texts from Lips by Tanya.')}
    if(s==='HELP') return say('Lips by Tanya. Reply CANCEL to cancel, STOP to opt out, or write a message and Tanya will get it.');
    if(!ACTIVE.includes(a.status)) return say('That request is closed. You can pick a new time on the site.');
    if(s==='CANCEL'){a.status='cancelled';say('Cancelled. Thanks for telling us.');return send('owner',first(a)+' cancelled #'+id+', '+fmt(a.start)+'. The time is open again.',id)}
    if(a.status==='offered'&&/^(YES|Y|OK|OKAY)$/.test(s)) {confirm(a,now);if(a.status!=='confirmed')say('That time just changed. Tanya will text you.');return}
    if(a.status==='offered'&&/^(NO|N)$/.test(s)){a.status='declined';say('No problem. You can pick another time on the site.');return send('owner',first(a)+' passed on '+fmt(a.start)+'. #'+id+' is closed and the time is open.',id)}
    send('owner','From '+first(a)+' (#'+id+'): '+text.trim()+'\nText them back at '+a.phone,id); say('Passed along to Tanya.');
  }
  /* Holds are not forever: an unanswered request frees its time. */
  /* Personal details do not outlive their use: finished appointments are dropped after 30 days. */
  function prune(now){S.appts=S.appts.filter(a=>a.end>now-30*DAY);S.blocks=S.blocks.filter(b=>b.end>now-DAY);for(const d in S.hours)if(+d<dayOf(now)-1)delete S.hours[d]}
  function expire(now){for(const a of S.appts) if((a.status==='pending'||a.status==='offered')&&(now>=a.at+cfg.hold||now>=a.start)){const o=a.status==='offered';a.status='expired';
    send('owner','#'+a.id+' '+first(a)+' expired. '+(o?'They never answered your offer.':'It was not answered in time.')+' The time is open again.',a.id);send('client',fmt(a.start)+' was not confirmed, so the hold has ended. You can pick another time on the site.',a.id)}}
  return {S,by,slots,conflict,request,owner,client,expire,prune,hoursFor,cfg};
}
/* SAMPLE settings until Tanya sets them. She can change the hours herself by text. */
const SETTINGS={services:[{id:'consult',name:'Consultation',mins:30}],areas:['Gurnee','Waukegan'],hours:{2:[600,1080],3:[600,1080],4:[600,1080],5:[600,1080],6:[600,960]},buffer:15,travel:30,step:30,notice:180,hold:1440};
/* Illinois time, whatever clock the server or the visitor is on. */
const local=d=>{const p={};for(const x of new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(d||new Date()))p[x.type]=+x.value;return dayNum(p.year,p.month-1,p.day)*DAY+p.hour*60+p.minute};
const api={SETTINGS,local,create,fromDate,dayOf,minOf,parts,fmt,fmtT,fmtD,DAY,DN,MN};
if(typeof module!=='undefined') module.exports=api; else root.Engine=api;
})(this);
