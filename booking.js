/* The booking form. When booking is open it talks to the server; until then it runs as a clearly marked preview. */
(()=>{
const $=i=>document.getElementById(i),CFG=Engine.SETTINGS,now=()=>Engine.local(),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
let mode='wait',E=null,open={},area=CFG.areas[0],day=null,time=null,token=null,a=null,was={},rang='',timer=0,busy=false;
const btn=(txt,cls,on,pressed)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=txt;b.onclick=on;if(pressed!=null)b.setAttribute('aria-pressed',pressed);return b};
const slots=(d,ar=area)=>mode==='live'?(open[ar]||{})[d]||[]:mode==='preview'?E.slots(d,'consult',ar,now()):[];
const keep=(k,v)=>{try{v===undefined?null:v===null?localStorage.removeItem(k):localStorage.setItem(k,v);return localStorage.getItem(k)}catch{return null}};
const errs=(o={})=>['name','phone','ok','send'].forEach(i=>{$('e-'+i).textContent=o[i]||'';if($(i).matches('input'))$(i).setAttribute('aria-invalid',!!o[i])});
const digits=()=>$('phone').value.replace(/\D/g,'').replace(/^1(?=\d)/,'').slice(0,10),good=()=>/^[2-9]\d{2}[2-9]\d{6}$/.test(digits());

function first(){const t=Engine.dayOf(now());for(let i=0;i<21;i++)if(slots(t+i).length)return t+i;return null}
async function load(){
  try{const c=new AbortController(),k=setTimeout(()=>c.abort(),9000),r=await fetch('/api/book',{signal:c.signal,cache:'no-store'});clearTimeout(k);
    if(r.status===404) mode='preview'; else if(!r.ok) throw 0; else{const j=await r.json();if(j.live){mode='live';open=j.open}else mode='preview'}
  }catch{mode='down'}
  if(mode==='preview'&&!E) E=Engine.create(CFG);
  $('preview').hidden=mode!=='preview'; if(day===null||!slots(day).length) day=first(); draw();
}
/* the sentence: three menus, refilled from her open times. A refill keeps the choice when it still exists. */
const fill=(id,list,val)=>{const s=$(id),k=JSON.stringify(list);if(s.dataset.k!==k){s.dataset.k=k;const o=list.map(([v,t])=>{const e=new Option(t,v);e.selected=v===val;return e});s.replaceChildren(...o)}else if(+s.value!==val&&s.value!==String(val)){s.value=String(val);s.dispatchEvent(new Event('cue:sync'))}s.disabled=list.length<2};
const near=(sl,t)=>sl.length?t==null?sl[0]:sl.reduce((b,s)=>Math.abs(s%1440-t%1440)<Math.abs(b%1440-t%1440)?s:b):null;
function draw(){
  const t=Engine.dayOf(now()),days=[];for(let i=0;i<21;i++)if(slots(t+i).length)days.push(t+i);
  const sl=day===null?[]:slots(day),ready=mode==='live'||mode==='preview';if(!sl.includes(time))time=near(sl,time);
  $('say').hidden=ready&&!days.length||mode==='down';$('hint').hidden=!ready||!days.length;
  fill('s-area',CFG.areas.map(x=>[x,x]),area);fill('s-day',days.length?days.map(d=>[d,Engine.fmtD(d)]):[['','a free day']],day??'');fill('s-time',sl.length?sl.map(s=>[s,Engine.fmtT(s)]):[['','a free time']],time??'');
  $('tn').textContent=mode==='wait'?'Checking open times.':ready&&!days.length?'Nothing is open in '+area+' in the next three weeks. Message @lipsbytanya on Instagram.':'';
  if(mode==='down'){const b=btn('Try again','fill',()=>{mode='wait';draw();load()});$('tn').append('Open times did not load. ',b)}
  if(ready&&!days.length){const o=CFG.areas.find(x=>x!==area);if(o)$('tn').append(' ',btn('Try '+o,'fill',()=>choose(o)))}
  const word=time?Engine.fmtD(day).split(' ')[0]+' '+Engine.fmtT(time):'';
  if(!busy&&(was.word!==word||was.time===undefined))$('send').innerHTML=time?'<span>Ask for&nbsp;<span class="clip"><span class="flip">'+word+'</span></span></span>':'Ask for a time';
  was={time,word};prog();status();
}
function choose(x){area=x;if(day===null||!slots(day).length){day=first()}draw()}
$('s-area').onchange=e=>choose(e.target.value);$('s-day').onchange=e=>{day=+e.target.value;$('e-send').textContent='';draw()};$('s-time').onchange=e=>{time=+e.target.value;$('e-send').textContent='';draw()};
function prog(){const left=[!$('name').value.trim()&&'your name',!good()&&'your number',!$('ok').checked&&'your OK to text you'].filter(Boolean),n=!time?15:100-25*left.length;
  $('prog').style.setProperty('--p',n);$('prog').hidden=!!a;$('pt').textContent=!time?area:area+', '+Engine.fmtD(day)+', '+Engine.fmtT(time)+(left.length?'. Next: '+left[0]+'.':'. Ready to send.')}
/* (847) 555-0100 as they type; leaves the cursor alone unless it is at the end. */
$('phone').addEventListener('input',e=>{const f=$('phone');if(f.selectionStart===f.value.length&&!/delete/.test(e.inputType||'')){const d=digits();f.value=d.length>6?'('+d.slice(0,3)+') '+d.slice(3,6)+'-'+d.slice(6):d.length>3?'('+d.slice(0,3)+') '+d.slice(3):d}});
['name','phone','ok'].forEach(i=>$(i).addEventListener('input',()=>{if(i==='name'?$('name').value.trim():i==='ok'?$('ok').checked:good()){$('e-'+i).textContent='';$(i).setAttribute('aria-invalid','false')}prog()}));

function status(){
  $('form').hidden=!!a;$('status').hidden=!a;if(!a){$('book').classList.remove('won');$('status').classList.remove('lit');return}
  const w=Engine.fmt(a.start)+' in '+a.area,r=[],won=a.status==='confirmed',sample=mode==='preview';
  const again=t=>{const b=btn(t,'btn',()=>{a=null;token=null;time=null;keep('lbt',null);clearTimeout(timer);errs();draw();if(mode==='live')load();$('book').scrollIntoView()});b.style='--c:var(--lilac);--h:var(--sky)';return b};
  $('status').classList.toggle('lit',won);$('book').classList.toggle('won',won);if(won&&rang!==w){rang=w;navigator.vibrate?.([20,60,30])}
  let h,p;
  if(sample&&!won){h='This is a preview';p='Nothing was sent. Once booking opens, '+w+' would be held here, and Tanya would get a text to answer.';const b=btn('See what a yes looks like','btn',()=>{a.status='confirmed';status()});b.style='--c:var(--mint);--h:var(--sky)';r.push(b,again('Back to the form'))}
  else if(sample){h='You’re booked';p='Preview only. When Tanya answers YES, the lips light up like this and the client gets a text.';r.push(again('Back to the form'))}
  else if(a.status==='pending'){h='Held for you';p=w+'. Tanya has a text about it now. You’ll get one when she answers, and these lips light up if you keep the page open.'}
  else if(a.status==='offered'){h='Tanya offered another time';p=w+' instead of '+Engine.fmt(a.was)+'.';const y=btn('Take '+Engine.fmtT(a.start),'btn',()=>answer('yes')),z=btn('Pass','btn',()=>answer('no'));y.style='--c:var(--mint);--h:var(--sky)';z.style='--c:var(--lilac);--h:var(--coral)';r.push(y,z)}
  else if(won){h='You’re booked';p=w+'. Tanya will text you the address. To cancel, reply CANCEL to our text.'}
  else{h=a.status==='expired'?'The hold ended':'That time is not booked';p=Engine.fmt(a.start)+' did not work out. You can pick another.';r.push(again('Pick another time'))}
  if($('st').textContent!==h)$('st').textContent=h;$('sp').textContent=p;$('sr').replaceChildren(...r);
}
async function check(){
  clearTimeout(timer);if(!token||mode==='preview')return;
  if(!document.hidden) try{const r=await fetch('/api/status?t='+encodeURIComponent(token),{cache:'no-store'});if(r.status===404){if(a){a=null;token=null;keep('lbt',null);draw()}return}if(r.ok){const n=await r.json(),c=JSON.stringify(n)!==JSON.stringify(a);a=n;if(c){status();prog()}}}catch{}
  if(a&&['pending','offered'].includes(a.status)) timer=setTimeout(check,8000);
  else if(a&&a.start<now()) {a=null;token=null;keep('lbt',null);draw()}
}
async function answer(w){try{await fetch('/api/status',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,answer:w})})}catch{}check()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});

const WHY={taken:'That time was just taken. The nearest open one is shown above.',already:'This number already has a request open. Reply to our text to change or cancel it.',stopped:'This number opted out of our texts. Text START to our number, then try again.',many:'Too many tries. Wait an hour, or message @lipsbytanya on Instagram.',phone:'Check the number. It needs to be a US mobile number.',name:'Enter your name.',consent:'Tanya confirms by text, so this box is needed.'};
$('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const o={};
  if(!$('name').value.trim())o.name=WHY.name;if(!good())o.phone='Enter a 10-digit US mobile number.';if(!$('ok').checked)o.ok=WHY.consent;if(!time)o.send='Pick a time first.';
  errs(o);if(!time){$('ask').scrollIntoView();return}
  if(Object.keys(o).length)return $(Object.keys(o)[0]).focus();
  if(mode==='preview'){a={status:'pending',start:time,area};draw();$('status').scrollIntoView({block:'center'});return}
  if(mode!=='live')return errs({send:'Open times have not loaded yet. Try again in a moment.'});
  busy=true;$('send').setAttribute('aria-busy','true');$('send').textContent='Sending';let j={};
  try{j=await(await fetch('/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({start:time,area,name:$('name').value,phone:digits(),note:$('note').value,consent:$('ok').checked,website:$('website').value})})).json()}catch{}
  busy=false;$('send').removeAttribute('aria-busy');was.time=undefined;
  if(j.ok&&j.token){token=j.token;keep('lbt',token);a={status:'pending',start:time,area};draw();$('status').scrollIntoView({block:'center'});timer=setTimeout(check,4000);return}
  const at=j.why==='phone'?'phone':j.why==='name'?'name':j.why==='consent'?'ok':'send';if(j.why==='taken')await load();else draw();
  errs({[at]:WHY[j.why]||'That did not go through. Check your connection and try again.'});
};
document.querySelectorAll('.town').forEach(b=>b.onclick=()=>{if(!a){choose(b.dataset.a);$('ask').scrollIntoView()}else $('book').scrollIntoView()});
document.querySelectorAll('.qa button').forEach(b=>b.onclick=()=>{const o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',o);$(b.getAttribute('aria-controls')).classList.toggle('open',o)});
draw();spinWords($('say'));load().then(()=>{token=mode==='live'?keep('lbt'):null;if(token)check()});
})();
