/* Two small WebGL scenes: the neon sign on its wall, and the light moving across the lips.
   Both draw only while something is changing, stop off screen, and fall back to a still picture. */
(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)');
const VS='attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0,1);}';
let cap=2;/* sharpness; drops if the phone cannot keep up */
function scene(canvas,fs,srcs,alpha=false){
  const gl=canvas.getContext('webgl',{alpha,antialias:false,powerPreference:'low-power'});if(!gl)return Promise.reject();
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 v;'+fs));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw 0;gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'p');gl.linkProgram(pr);gl.useProgram(pr);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const u={},U=n=>u[n]||(u[n]=gl.getUniformLocation(pr,n));
  const size=()=>{const d=Math.min(devicePixelRatio||1,cap),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d);if(w&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}};
  return Promise.all(srcs.map(async(s,i)=>{const im=new Image();im.src=s;await im.decode();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);for(const[k,x]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);gl.uniform1i(U('t'+i),i)}))
  .then(()=>({gl,U,size,draw(){gl.drawArrays(gl.TRIANGLES,0,3)}}));
}
/* Run step(dt) each frame while it returns true and the canvas is on screen. */
function loop(canvas,step){let on=false,run=false,last=0;const f=t=>{const dt=Math.min(400,Math.max(0,t-last));last=t;if(on&&step(dt))requestAnimationFrame(f);else run=false};
  const wake=()=>{if(on&&!run){run=true;last=performance.now();requestAnimationFrame(f)}};
  new IntersectionObserver(e=>{on=e[0].isIntersecting;wake()}).observe(canvas);return wake}

/* ---- the sign ---- */
const NOISE='float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';
const SIGN=NOISE+`uniform sampler2D t0,t1;uniform vec2 res,org,fin;uniform float sc,fi;uniform vec4 on;
float hh(vec2 q){return n(q*vec2(.022,.13))*1.1+n(q*vec2(.075,.21)+9.)*.65+n(q*.55)*.24+n(q*.012)*1.5;}
float tube(vec2 s,vec2 o){vec2 c=clamp(s,.002,.998);return texture2D(t0,(c+o)*.5).r*step(0.,s.x)*step(s.x,1.)*step(0.,s.y)*step(s.y,1.);}
float spill(vec2 s,float i){vec2 c=clamp(s*.5+.25,.004,.996);float a=texture2D(t1,vec2((c.x+i)*.25,c.y)).r;return a*a*2.2;}
void main(){vec2 px=v*res,q=(px-org)/sc,s=q/1000.;
 float a=hh(q),bx=hh(q+vec2(2.,0))-a,by=hh(q+vec2(0,2.))-a;
 vec4 sp=vec4(spill(s,0.),spill(s,1.),spill(s,2.),spill(s,3.));
 float w=1.+clamp(-by*1.05-bx*.4,-.34,.34)*.62+(n(q*.006)-.5)*.16;
 vec3 base=vec3(.150,.086,.071),halo=vec3(1.,.337,.212),core=vec3(1.,.93,.895),tb=vec3(1.,.47,.345);
 vec3 c=(base+halo*.62*dot(sp,on))*w;
 vec2 d=q-fin;float r=length(d);vec2 dir=d/(r+30.);float lit=exp(-r*r/36000.)*fi;c+=halo*lit*(.42+clamp(dot(vec2(bx,by),-dir)*2.6,-.35,.6));
 vec4 t=vec4(tube(s,vec2(0,0)),tube(s,vec2(1,0)),tube(s,vec2(0,1)),tube(s,vec2(1,1)));
 for(int i=0;i<4;i++){float e=i==0?t.x:i==1?t.y:i==2?t.z:t.w,o=i==0?on.x:i==1?on.y:i==2?on.z:on.w;if(e<.01)continue;
  float ds=30.-e*40.,m=smoothstep(1.2,-1.2,ds),k=clamp(-ds/5.5,0.,1.),rim=exp(-ds*ds/26.)*step(0.,ds)*o;
  c=mix(c,tb,rim*.72);vec3 off=mix(vec3(.36,.26,.235),vec3(.66,.54,.51),k)*(1.+lit*.6),lt=mix(tb,core,pow(k,.35));c=mix(c,mix(off,lt,clamp(o,0.,1.)),m);}
 c+=(h(px+fi)-.5)*.012;gl_FragColor=vec4(c,1);}`;
const hero=document.getElementById('hero'),cv=document.getElementById('sign');
/* Each tube catches, dips once, then holds: four gentle dips, never more than two in any second (the safety limit is three). */
const strike=t=>t<0?0:t<110?.75*t/110:t<230?.75-.45*(t-110)/120:t<420?.3+.7*(t-230)/190:1;
if(cv)scene(cv,SIGN,['sign-tubes.avif','sign-spill.avif']).then(({gl,U,size,draw})=>{
  let T=still.matches||hero.classList.contains('flat')?9e3:-250,fx=500,fy=400,gx=500,gy=400,fi=0,gi=0,shut=1,ox=0,oy=0,sc=1,quiet=0;
  const place=()=>{size();const W=cv.clientWidth,d=cv.width/W;if(W>=760){const w=Math.min(620,W*.58);sc=w/1000*d;ox=(W-w-6)*d;oy=6*d}else{const w=Math.min(W,560);sc=w/1000*d;ox=(W-w)/2*d;oy=Math.max(4,(cv.clientHeight-W*1.68)*.22)*d}gl.uniform2f(U('res'),cv.width,cv.height);gl.uniform2f(U('org'),ox,oy);gl.uniform1f(U('sc'),sc)};
  let slow=0;const step=dt=>{if(dt>30&&cap>1&&++slow>10){slow=0;cap=Math.max(1,cap-.5);place()}if(T<3e3)T+=dt;fx+=(gx-fx)*.18;fy+=(gy-fy)*.18;fi+=(gi-fi)*.08;
    const y=Math.min(1,Math.max(0,-hero.getBoundingClientRect().top/(hero.offsetHeight*.85))),s=still.matches?1:1-y*.8;const mv=Math.abs(s-shut);shut+=(s-shut)*.25;
    gl.uniform4f(U('on'),strike(T)*shut,strike(T-550)*shut,strike(T-1150)*shut,strike(T-1750)*shut);gl.uniform2f(U('fin'),fx,fy);gl.uniform1f(U('fi'),fi);draw();
    const busy=T<3e3||mv>.002||Math.abs(gi-fi)>.004||Math.abs(gx-fx)>.3;quiet=busy?0:quiet+1;return quiet<8};
  place();step(0);hero.classList.add('live');const wake=loop(cv,step);
  addEventListener('scroll',wake,{passive:true});new ResizeObserver(()=>{place();draw();wake()}).observe(cv);
  const at=(x,y)=>{const b=cv.getBoundingClientRect(),d=cv.width/b.width;gx=((x-b.left)*d-ox)/sc;gy=((y-b.top)*d-oy)/sc;if(fi<.02){fx=gx;fy=gy}gi=1;wake()},off=()=>{gi=0;wake()};
  if(!still.matches){hero.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')at(e.clientX,e.clientY)});hero.addEventListener('pointerleave',off);
    hero.addEventListener('touchstart',e=>at(e.touches[0].clientX,e.touches[0].clientY),{passive:true});hero.addEventListener('touchmove',e=>at(e.touches[0].clientX,e.touches[0].clientY),{passive:true});hero.addEventListener('touchend',off,{passive:true});hero.addEventListener('touchcancel',off,{passive:true})}
}).catch(()=>hero.classList.add('flat'));
/* Slow connection: show the lit still picture until the live sign is ready. */
setTimeout(()=>{if(!hero.classList.contains('live'))hero.classList.add('flat')},2500);

/* ---- light across the lips: the gloss follows a finger, or the scroll when no one is touching ---- */
const GLOSS=`uniform sampler2D t0;uniform vec2 res,tex,lp;uniform float k;
float l0(vec2 q){return dot(texture2D(t0,q).rgb,vec3(.33,.5,.17));}
float l(vec2 q){vec2 a=vec2(4.)/tex;return .2*(l0(q)+l0(q+a)+l0(q-a)+l0(q+vec2(a.x,-a.y))+l0(q+vec2(-a.x,a.y)));}
void main(){float ra=res.x/res.y,ta=tex.x/tex.y;vec2 q=v;if(ra>ta){q.y=(v.y-.5)*ta/ra+.5;}else{q.x=(v.x-.5)*ra/ta+.5;}
 vec4 tx=texture2D(t0,q);vec3 c=tx.rgb;vec2 e=vec2(7.)/tex,g=vec2(l(q+vec2(e.x,0))-l(q-vec2(e.x,0)),l(q+vec2(0,e.y))-l(q-vec2(0,e.y)));
 vec2 d=(lp-v)*vec2(ra,1.);float r=length(d);
 float lip=tx.a;
 vec3 N=normalize(vec3(-g*4.,1.)),L=normalize(vec3(d,.34)),H=normalize(L+vec3(0,0,1));
 float sp=pow(max(dot(N,H),0.),30.)*lip*exp(-r*r*3.2),fall=mix(1.,.52+.72*exp(-r*r*2.4),k);
 c=c*fall+vec3(1.,.90,.88)*sp*.5*k;gl_FragColor=vec4(c*tx.a,tx.a);}`;
const gc=document.getElementById('gloss');
if(gc&&!still.matches){const go=new IntersectionObserver((e,o)=>{if(!e[0].isIntersecting)return;o.disconnect();
  scene(gc,GLOSS,['lips-cut.avif'],true).then(({gl,U,size,draw})=>{let x=.1,y=.3,tx=.1,ty=.3,touch=0,k=0;
    const place=()=>{size();gl.uniform2f(U('res'),gc.width,gc.height);gl.uniform2f(U('tex'),743,571)};
    const step=dt=>{if(!touch){const b=gc.getBoundingClientRect(),p=Math.min(1,Math.max(0,(innerHeight-b.top)/(innerHeight+b.height)));tx=.02+.96*p;ty=.22+.5*p}
      x+=(tx-x)*.14;y+=(ty-y)*.14;k+=(1-k)*.06;gl.uniform2f(U('lp'),x,y);gl.uniform1f(U('k'),k);draw();return Math.abs(tx-x)+Math.abs(ty-y)>.0015||k<.99};
    place();step(0);gc.parentNode.classList.add('live');const wake=loop(gc,step);addEventListener('scroll',wake,{passive:true});new ResizeObserver(()=>{place();draw();wake()}).observe(gc);
    const at=(X,Y)=>{const b=gc.getBoundingClientRect();touch=1;tx=(X-b.left)/b.width;ty=(Y-b.top)/b.height;wake()},off=()=>{touch=0;wake()};
    gc.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')at(e.clientX,e.clientY)});gc.addEventListener('pointerleave',off);
    for(const n of['touchstart','touchmove'])gc.addEventListener(n,e=>at(e.touches[0].clientX,e.touches[0].clientY),{passive:true});for(const n of['touchend','touchcancel'])gc.addEventListener(n,off,{passive:true});
  }).catch(()=>{})},{rootMargin:'300px'});go.observe(gc)}
})();
