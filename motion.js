/* The light comes on: pictures, words and steps go from dim to lit as they are reached. */
(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,$$=s=>[...document.querySelectorAll(s)];
/* Quote: each word lights as it is read. The dim state still passes 4.5:1. */
const q=document.querySelector('blockquote');
if(q&&!still){q.innerHTML=q.textContent.split(/(\s+)/).map(w=>w.trim()?'<span>'+w+'</span>':w).join('')}
const words=$$('blockquote span'),steps=$$('#steps li'),stage=document.getElementById('stage');
if(still)return;
const io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){e.target.classList.add('seen');io.unobserve(e.target)}},{threshold:.22});
$$('#portrait,#smile,.town,footer').forEach(e=>io.observe(e));
let tick=0;const set=s=>{if(stage&&stage.dataset.s!==String(s))stage.dataset.s=s};
const deep=$$('#portrait,#gloss-fig');
function read(){tick=0;const H=innerHeight;
  /* --s runs 1 to -1 as a scene crosses the screen: the tubes sit behind her, so they travel further. */
  for(const d of deep){const b=d.getBoundingClientRect();if(b.top<H&&b.bottom>0)d.style.setProperty('--s',((b.top+b.height/2-H/2)/(H/2+b.height/2)).toFixed(3))}
  if(words.length){const b=q.getBoundingClientRect();if(b.top<H&&b.bottom>0){const p=(H*.86-b.top)/(b.height+H*.3);words.forEach((w,i)=>w.classList.toggle('on',p>(i+.5)/words.length))}}
  if(steps.length){const line=innerWidth>=760?H*.62:H*.78;let s=0;steps.forEach((l,i)=>{const on=l.getBoundingClientRect().top<line;l.classList.toggle('on',on);if(on)s=i+1});set(s)}}
const ask=()=>{if(!tick)tick=requestAnimationFrame(read)};addEventListener('scroll',ask,{passive:true});addEventListener('resize',ask);read();
})();
