const ttl=8*60*60;
const hex=v=>Array.from(new Uint8Array(v),b=>b.toString(16).padStart(2,'0')).join('');
const encode=v=>new TextEncoder().encode(v);
const hash=async v=>hex(await crypto.subtle.digest('SHA-256',encode(v)));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const str=(v,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail(400,'Invalid text input.');return v.trim();};
const num=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)fail(400,'Invalid numeric input.');return v;};
const choice=(v,values)=>{if(!values.includes(v))fail(400,'Invalid option.');return v;};
function equal(a,b){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function email(v){const e=str(v,5,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))fail(400,'Enter a valid email.');return e;}
export default {async fetch(req,env) {
 const db=env.DB,u=new URL(req.url),path=u.pathname,method=req.method;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
 const out=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...headers,...extra}});
 try {
 if(!db)fail(503,'Database connection is not configured.');
 if(!['/setup','/register','/login','/logout','/rotate-code','/dashboard','/rooms','/assign','/student-status','/complaints','/complaint-response','/notices','/rent'].includes(path))fail(404,'Not found.');
 if(!['GET','POST'].includes(method))fail(405,'Method not allowed.');
 const stmt=(q,...a)=>db.prepare(q).bind(...a), get=(q,...a)=>stmt(q,...a).first(), all=async(q,...a)=>(await stmt(q,...a).all()).results, run=(q,...a)=>stmt(q,...a).run();
 const token=req.headers.get('cookie')?.match(/(?:^|; *)hostel_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 const user=token&&await get('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>unixepoch()',await hash(token));
 const data=method==='POST'?await payload(req,u.origin):{};
 const cookie=(v,age)=>`hostel_session=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
 const id=(v)=>num(v,1,Number.MAX_SAFE_INTEGER);
 async function rate(){const key=await hash((env.CLIENT_IP||'unknown').slice(0,128)),window=Math.floor(Date.now()/60000);
 await run('DELETE FROM attempts WHERE window<?',window-60);
 const a=await get('INSERT INTO attempts(owner,window,n) VALUES(?,?,1) ON CONFLICT(owner) DO UPDATE SET n=CASE WHEN attempts.window=excluded.window THEN attempts.n+1 ELSE 1 END,window=excluded.window RETURNING n',key,window);
 if(a.n>12)fail(429,'Too many attempts. Try again in one minute.');}
 async function add(role){
  const mail=email(data.email);if(env.HOSTEL_SYNTHETIC_ONLY!=='false'&&!mail.endsWith('@example.test'))fail(400,'Use an @example.test address.');
  const salt=hex(crypto.getRandomValues(new Uint8Array(16))),code=hex(crypto.getRandomValues(new Uint8Array(24))),digest=await hash(salt+code),name=str(data.name,1,100);
  if(role==='admin'){
   const res=await run("INSERT INTO users(name,email,salt,digest,role) SELECT ?,?,?,?,'admin' WHERE NOT EXISTS(SELECT 1 FROM users WHERE role='admin')",name,mail,salt,digest);if(!res.meta.changes)fail(409,'Admin is already set up.');
  }else await db.batch([stmt("INSERT INTO users(name,email,salt,digest,role) VALUES(?,?,?,?,'student')",name,mail,salt,digest),stmt('INSERT INTO students(user_id) SELECT id FROM users WHERE email=?',mail)]);
  return code;
 }
 async function signIn(uid){
  const next=hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([stmt('DELETE FROM sessions WHERE expires<=unixepoch() OR token=?',token?await hash(token):''),stmt('INSERT INTO sessions VALUES(?,?,unixepoch()+?)',await hash(next),uid,ttl)]);
  return out({ok:true},200,{'Set-Cookie':cookie(next,ttl)});
 }
 async function secretMatches(value,configured){
  return typeof configured==='string'&&configured.length>=32&&typeof value==='string'&&value.length<=128&&equal(await hash(value),await hash(configured));
 }
 if(method==='POST'&&path==='/setup'){
  if(!await secretMatches(data.setup,env.HOSTEL_SETUP_TOKEN))fail(403,'Setup disabled or not authorized.');
  await env.migrate();
  const accessCode=await add('admin');
  return out({accessCode},201);
 }
 if(method==='POST'&&path==='/register'){
  await rate();
  if(!await secretMatches(data.invite,env.HOSTEL_STUDENT_INVITE))fail(403,'A valid hostel invitation is required.');
  return out({accessCode:await add('student')},201);
 }
 if(method==='POST'&&path==='/login'){
  await rate();const a=await get('SELECT * FROM users WHERE email=?',email(data.email));if(typeof data.accessCode!=='string'||!(/^[a-f0-9]{48}$/).test(data.accessCode))fail(401,'Email or access code did not match.'); const digest=await hash((a?.salt??'00000000000000000000000000000000')+data.accessCode);
  if(!a||!equal(digest,a.digest))fail(401,'Email or access code did not match.');return signIn(a.id);
 }
 if(!user)fail(401,'Sign in to continue.');
 if(method==='POST'&&path==='/logout'){await run('DELETE FROM sessions WHERE token=?',await hash(token));return out({ok:true},200,{'Set-Cookie':cookie('',0)});}
 if(method==='POST'&&path==='/rotate-code'){
  await rate();
  const salt=hex(crypto.getRandomValues(new Uint8Array(16))),code=hex(crypto.getRandomValues(new Uint8Array(24))),digest=await hash(salt+code);
  await db.batch([stmt('UPDATE users SET salt=?,digest=? WHERE id=?',salt,digest,user.id),stmt('DELETE FROM sessions WHERE user_id=? AND token<>?',user.id,await hash(token))]);
  return out({accessCode:code});
 }
 const admin=user.role==='admin', own=table=>admin?all('SELECT * FROM '+table+' ORDER BY id DESC'):all('SELECT * FROM '+table+' WHERE user_id=? ORDER BY id DESC',user.id);
if(method==='GET'&&path==='/dashboard'){
const s='SELECT s.user_id,u.name,s.active,s.bed,r.label AS room,b.label AS bed_label FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN beds b ON b.id=s.bed LEFT JOIN rooms r ON r.id=b.room';
return out({user,students:admin?await all(s):await all(s+' WHERE s.user_id=?',user.id),beds:admin?await all('SELECT b.id,b.label,r.label AS room,s.user_id AS occupant FROM beds b JOIN rooms r ON r.id=b.room LEFT JOIN students s ON s.bed=b.id'):[],complaints:await own('complaints'),notices:await all('SELECT id,title,message FROM notices ORDER BY id DESC'),rent:await own('rent')});
}

 if(method!=='POST')fail(404,'Not found.');
 if(path==='/complaints'){if(admin)fail(403,'Students only.');const r=await run('INSERT INTO complaints(user_id,description) SELECT user_id,? FROM students WHERE user_id=? AND active=1',str(data.description,5,1000),user.id);if(!r.meta.changes)fail(403,'Student account is inactive.');return out({ok:true},201);}
 if(!admin)fail(403,'Administrator access required.');
 if(path==='/rooms'){
 const cap=num(data.capacity,1,30),label=str(data.label,1,30);
 await db.batch([stmt('INSERT INTO rooms(label) VALUES(?)',label),...Array.from({length:cap},(_,i)=>stmt('INSERT INTO beds(room,label) SELECT id,? FROM rooms WHERE label=?',i+1,label))]);
 }else if(path==='/assign'){
 const uid=id(data.student),bed=data.bed===null?null:id(data.bed);
 const r=await run('UPDATE students SET bed=? WHERE user_id=? AND active=1 AND (? IS NULL OR EXISTS(SELECT 1 FROM beds WHERE id=?))',bed,uid,bed,bed);
 if(!r.meta.changes)fail(404,'Active student or bed not found.');
 }else if(path==='/student-status'){
 const active=choice(data.active,[true,false]);
 if(!(await run(active?'UPDATE students SET active=1 WHERE user_id=?':'UPDATE students SET active=0,bed=NULL WHERE user_id=?',id(data.student))).meta.changes)fail(404,'Student not found.');
 }else if(path==='/complaint-response'){
 if(!(await run('UPDATE complaints SET status=?,response=? WHERE id=?',choice(data.status,['Open','In progress','Resolved']),str(data.response,1,1000),id(data.id))).meta.changes)fail(404,'Complaint not found.');
 }else if(path==='/notices')await run('INSERT INTO notices(title,message,author) VALUES(?,?,?)',str(data.title,1,100),str(data.message,1,1000),user.id);
 else if(path==='/rent'){const uid=id(data.student),month=str(data.month,7,7);if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))fail(400,'Use YYYY-MM.');
 if(!await get('SELECT 1 FROM students WHERE user_id=?',uid))fail(404,'Student not found.');
 await run('INSERT INTO rent(user_id,month,amount,status) VALUES(?,?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET amount=excluded.amount,status=excluded.status',uid,month,num(data.amount,1,1000000),choice(data.status,['Pending','Paid','Overdue']));
 }else fail(404,'Not found.');
 return out({ok:true});
 }catch(e){if(e.status)return out({error:e.message},e.status);if(/UNIQUE constraint failed/i.test(String(e.message)))return out({error:'A record with these details already exists.'},409);return out({error:'Could not complete that request.'},500);}
}};
async function payload(req,origin){
 if(req.headers.get('origin')!==origin)fail(403,'Request origin not allowed.');
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')fail(415,'Expected JSON.');
 if(!req.body)fail(400,'Request body required.');
 const r=req.body.getReader(),decoder=new TextDecoder();let n=0,text='';
 for(;;){const {value,done}=await r.read();if(done)break;n+=value.length;if(n>16384){await r.cancel();fail(413,'Request too large.');}text+=decoder.decode(value,{stream:true});}
 try{const v=JSON.parse(text+decoder.decode());if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{fail(400,'Invalid request body.');}
}
