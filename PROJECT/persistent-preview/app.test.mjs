import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {app} from './server.mjs';
test('real HTTP, persistent state and role boundaries',async()=>{
 const path=await mkdtemp(join(tmpdir(),'hostel-db-'));const file=join(path,'test.db');
 const origin='http://127.0.0.1';const pwd='synthetic-only-123';
 let service,root;
 async function start(){service=app({file,origin});await new Promise((r,j)=>{service.server.once('error',j);service.server.listen(0,'127.0.0.1',r);});root=origin+':'+service.server.address().port;}
 async function stop(){await new Promise(r=>service.server.close(r));service.close();service=null;}
 async function req(path,{data,cookie,expected=200,source=origin}={}){const r=await fetch(root+path,{method:data===undefined?'GET':'POST',headers:{origin:source,...(data===undefined?{}:{'content-type':'application/json'}),...(cookie?{cookie}:{})},body:data===undefined?undefined:JSON.stringify(data)});assert.equal(r.status,expected,path+' '+await r.clone().text());return {body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const login=async email=>(await req('/login',{data:{email,password:pwd}})).cookie;
 try{
 await start();assert.equal((await fetch(root)).status,200);
 await req('/dashboard',{expected:401});
 const a='one@example.test',b='two@example.test',admin='admin@example.test';service.provisionAdmin({name:'Test admin',email:admin,password:pwd});
 for(const [name,email] of [['One',a],['Two',b]])await req('/register',{data:{name,email,password:pwd,role:'admin'},expected:201});
 await req('/login',{data:{email:a,password:'synthetic-wrong-123'},expected:401});
 const c1=await login(a),c2=await login(b),ca=await login(admin);
 const d1=(await req('/dashboard',{cookie:c1})).body;assert.equal(d1.user.role,'student');assert.equal(d1.students.length,1);
 await req('/rooms',{cookie:c1,data:{label:'X',capacity:1},expected:403});
 await req('/rooms',{cookie:ca,data:{label:'101',capacity:1},source:'http://other.test',expected:403});
 await req('/rooms',{cookie:ca,data:{label:'101',capacity:0},expected:400});
 await req('/rooms',{cookie:ca,data:{label:'101',capacity:1}});
 const roster=(await req('/dashboard',{cookie:ca})).body, [s1,s2]=roster.students, bed=roster.beds[0].id;
 await req('/assign',{cookie:ca,data:{student:s1.user_id,bed}});
 await req('/assign',{cookie:ca,data:{student:s2.user_id,bed},expected:409});
 await req('/complaints',{cookie:c1,data:{description:'Synthetic issue'},expected:201});
 const issue=(await req('/dashboard',{cookie:ca})).body.complaints[0];
 await req('/complaint-response',{cookie:ca,data:{id:issue.id,status:'Resolved',response:'Checked'}});
 await req('/notices',{cookie:ca,data:{title:'Test notice',message:'Synthetic announcement'}});
 await req('/rent',{cookie:ca,data:{student:s1.user_id,month:'2027-02',amount:2500,status:'Paid'}});
 let other=(await req('/dashboard',{cookie:c2})).body;assert.equal(other.students[0].room,null);assert.equal(other.rent.length,0);assert.equal(other.complaints.length,0);assert.equal(other.beds.length,0);assert.equal(other.notices.length,1);
 await req('/logout',{cookie:c1,data:{}});await req('/dashboard',{cookie:c1,expected:401});
 await stop();await start();
 const fresh=await login(a);assert.notEqual(fresh,c1);
 const after=(await req('/dashboard',{cookie:fresh})).body;
 assert.equal(after.students[0].room,'101');assert.equal(after.rent[0].amount,2500);assert.equal(after.complaints[0].status,'Resolved');assert.equal(after.notices.length,1);
 }finally{if(service)await stop();await rm(path,{recursive:true,force:true});}
});
