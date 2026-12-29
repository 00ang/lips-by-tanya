/* Local site plus endpoints, against the stand-ins. node tests/serve.js 8123 [live|preview] */
const F=require('./fake.js'),http=require('http'),fs=require('fs'),path=require('path');if(process.argv[3]==='preview')process.env.BOOKING_LIVE='0';
const T={html:'text/html',js:'text/javascript',avif:'image/avif',woff2:'font/woff2'};
http.createServer(async(q,s)=>{const u=new URL(q.url,'http://x');
  if(u.pathname==='/_sent')return s.end(JSON.stringify(F.sent));
  if(u.pathname==='/_text'){const C=require('../api/_core.js');await C.change((E,n)=>E.owner(u.searchParams.get('b'),n));await C.flush();return s.end('ok')}
  if(u.pathname.startsWith('/api/')){let b='';for await(const c of q)b+=c;try{q.body=JSON.parse(b)}catch{q.body={}}return require('..'+u.pathname+'.js')(q,s)}
  const f=path.join(__dirname,'..',u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(f)){s.statusCode=404;return s.end()}s.setHeader('content-type',T[f.split('.').pop()]||'text/plain');s.end(fs.readFileSync(f))}).listen(+process.argv[2]);
