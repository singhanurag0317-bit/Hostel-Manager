import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const ttl=8*60*60;
const hash=v=>createHash('sha256').update(v).digest('hex');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const str=(v,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail(400,'Invalid text input.');return v.trim();};
const num=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)fail(400,'Invalid numeric input.');return v;};
const choice=(v,values)=>{if(!values.includes(v))fail(400,'Invalid option.');return v;};
function password(v,salt){if(typeof v!=='string'||v.length<12||v.length>128)fail(400,'Use a password of 12 to 128 characters.');return scryptSync(v,salt,64);}
function email(v){const e=str(v,5,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))fail(400,'Enter a valid email.');return e;}
export function app({file,origin,secure=false}){
const db=new DatabaseSync(file);
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,digest TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','student')));
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY,label TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS beds(id INTEGER PRIMARY KEY,room INTEGER NOT NULL REFERENCES rooms(id),label INTEGER NOT NULL,UNIQUE(room,label));
CREATE TABLE IF NOT EXISTS students(user_id INTEGER PRIMARY KEY REFERENCES users(id),bed INTEGER UNIQUE REFERENCES beds(id),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)));
CREATE TABLE IF NOT EXISTS complaints(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES students(user_id),description TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN('Open','In progress','Resolved')),response TEXT);
CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY,title TEXT NOT NULL,message TEXT NOT NULL,author INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS rent(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES students(user_id),month TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),status TEXT NOT NULL CHECK(status IN('Pending','Paid','Overdue')),UNIQUE(user_id,month));`);
const run=(q,...a)=>db.prepare(q).run(...a), get=(q,...a)=>db.prepare(q).get(...a), all=(q,...a)=>db.prepare(q).all(...a);
const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}};
const insertUser=(data,role)=>tx(()=>{const salt=randomBytes(16).toString('hex');const digest=password(data.password,salt).toString('hex');const uid=Number(run('INSERT INTO users(name,email,salt,digest,role) VALUES(?,?,?,?,?)',str(data.name,1,100),email(data.email),salt,digest,role).lastInsertRowid);if(role==='student')run('INSERT INTO students(user_id) VALUES(?)',uid);return uid;});
const cookie=(v,age)=>`hostel_session=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure?'; Secure':''}`;
const profile=(token)=>token&&get('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>unixepoch()',hash(token));
async function payload(req){if(req.headers.origin!==origin)fail(403,'Request origin not allowed.');if(req.headers['content-type']?.split(';')[0]!=='application/json')fail(415,'Expected JSON.');let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>16384)fail(413,'Request too large.');chunks.push(chunk);}try{const v=JSON.parse(Buffer.concat(chunks));if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{fail(400,'Invalid request body.');}}
const attempts=new Map();
function rate(key){const now=Date.now();for(const [k,v] of attempts){if(now-v.start>=60000)attempts.delete(k);}const entry=attempts.get(key)??{n:0,start:now};if(++entry.n>12)fail(429,'Too many attempts. Try again in one minute.');attempts.set(key,entry);}
const shell=readFileSync(new URL('index.html',import.meta.url));const script=readFileSync(new URL('ui.js',import.meta.url));const css=readFileSync(new URL('ui.css',import.meta.url));
const server=createServer(async(req,res)=>{
res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
const out=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v));};
try{
const path=new URL(req.url,origin).pathname, method=req.method;
if(method==='GET'&&['/','/ui.js','/ui.css'].includes(path)){const [mime,body]=path==='/'?['text/html',shell]:path.endsWith('.js')?['text/javascript',script]:['text/css',css];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});return res.end(body);}
if(!['GET','POST'].includes(method))fail(405,'Method not allowed.');
const token=req.headers.cookie?.match(/(?:^|; *)hostel_session=([a-f0-9]{64})(?:;|$)/)?.[1],user=profile(token);
const data=method==='POST'?await payload(req):{};
if(method==='POST'&&path==='/register'){rate(req.socket.remoteAddress);insertUser(data,'student');return out({ok:true},201);}
if(method==='POST'&&path==='/login'){rate(req.socket.remoteAddress);const u=get('SELECT * FROM users WHERE email=?',email(data.email));const actual=password(data.password,u?.salt??'00000000000000000000000000000000');if(!u||!timingSafeEqual(actual,Buffer.from(u.digest,'hex')))fail(401,'Email or password did not match.');const t=randomBytes(32).toString('hex');tx(()=>{run('DELETE FROM sessions WHERE expires<=unixepoch() OR token=?',token?hash(token):'');run('INSERT INTO sessions VALUES(?,?,unixepoch()+?)',hash(t),u.id,ttl);});res.setHeader('Set-Cookie',cookie(t,ttl));return out({ok:true});}
if(!user)fail(401,'Sign in to continue.');
if(method==='POST'&&path==='/logout'){run('DELETE FROM sessions WHERE token=?',hash(token));res.setHeader('Set-Cookie',cookie('',0));return out({ok:true});}
const admin=user.role==='admin';
const own=(table)=>admin?all('SELECT * FROM '+table+' ORDER BY id DESC'):all('SELECT * FROM '+table+' WHERE user_id=? ORDER BY id DESC',user.id);
if(method==='GET'&&path==='/dashboard'){
const s='SELECT s.user_id,u.name,s.active,s.bed,r.label AS room,b.label AS bed_label FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN beds b ON b.id=s.bed LEFT JOIN rooms r ON r.id=b.room';
return out({user,students:admin?all(s):all(s+' WHERE s.user_id=?',user.id),beds:admin?all('SELECT b.id,b.label,r.label AS room,s.user_id AS occupant FROM beds b JOIN rooms r ON r.id=b.room LEFT JOIN students s ON s.bed=b.id'):[],complaints:own('complaints'),notices:all('SELECT id,title,message FROM notices ORDER BY id DESC'),rent:own('rent')});
}
if(method!=='POST')fail(404,'Not found.');
const id=(v)=>num(v,1,Number.MAX_SAFE_INTEGER);
if(path==='/complaints'){if(admin)fail(403,'Students only.');if(!get('SELECT 1 FROM students WHERE user_id=? AND active=1',user.id))fail(403,'Student account is inactive.');run('INSERT INTO complaints(user_id,description) VALUES(?,?)',user.id,str(data.description,5,1000));return out({ok:true},201);}
if(!admin)fail(403,'Administrator access required.');
if(path==='/rooms')tx(()=>{const cap=num(data.capacity,1,30);const room=Number(run('INSERT INTO rooms(label) VALUES(?)',str(data.label,1,30)).lastInsertRowid);for(let i=1;i<=cap;i++)run('INSERT INTO beds(room,label) VALUES(?,?)',room,i);});
else if(path==='/assign')tx(()=>{const uid=id(data.student);const bed=data.bed===null?null:id(data.bed);if(!get('SELECT 1 FROM students WHERE user_id=? AND active=1',uid))fail(404,'Active student not found.');if(bed!==null&&!get('SELECT 1 FROM beds WHERE id=?',bed))fail(404,'Bed not found.');if(bed!==null&&get('SELECT 1 FROM students WHERE bed=? AND user_id<>?',bed,uid))fail(409,'Bed is already assigned.');run('UPDATE students SET bed=? WHERE user_id=?',bed,uid);});
else if(path==='/student-status')tx(()=>{const active=choice(data.active,[true,false]);const uid=id(data.student);const r=run(active?'UPDATE students SET active=1 WHERE user_id=?':'UPDATE students SET active=0,bed=NULL WHERE user_id=?',uid);if(!r.changes)fail(404,'Student not found.');});
else if(path==='/complaint-response'){const r=run('UPDATE complaints SET status=?,response=? WHERE id=?',choice(data.status,['Open','In progress','Resolved']),str(data.response,1,1000),id(data.id));if(!r.changes)fail(404,'Complaint not found.');}
else if(path==='/notices')run('INSERT INTO notices(title,message,author) VALUES(?,?,?)',str(data.title,1,100),str(data.message,1,1000),user.id);
else if(path==='/rent'){const uid=id(data.student),month=str(data.month,7,7);if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))fail(400,'Use YYYY-MM.');if(!get('SELECT 1 FROM students WHERE user_id=?',uid))fail(404,'Student not found.');run('INSERT INTO rent(user_id,month,amount,status) VALUES(?,?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET amount=excluded.amount,status=excluded.status',uid,month,num(data.amount,1,1000000),choice(data.status,['Pending','Paid','Overdue']));}
else fail(404,'Not found.');
return out({ok:true});
}catch(e){if(e.status)return out({error:e.message},e.status);if(e.errcode===2067||e.errcode===1555)return out({error:'A record with these details already exists.'},409);console.error(e.code??'Unexpected application error');return out({error:'Could not complete that request.'},500);}
});
return {server,close:()=>db.close(),provisionAdmin:data=>insertUser(data,'admin')};
}
