import assert from 'node:assert/strict';
import test from 'node:test';
import {createClient} from '@libsql/client';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import app from './application.mjs';
import {bindDatabase,migrate} from './libsql.mjs';

test('hosted release: setup, student and admin roles, conflicts and persistence',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'hostel-test-'));
  const url='file:'+join(directory,'data.db'), origin='https://hostel.example.test';
  const setup='synthetic-admin-setup-test-key-only-12345', invite='synthetic-student-invitation-key-only-12345';
  let client=createClient({url});
  t.after(async()=>{client.close();await rm(directory,{recursive:true,force:true});});
  async function call(path,data,cookie,expected=200,address='192.0.2.1',requestOrigin=origin){
    const headers={origin:requestOrigin,'content-type':'application/json'};
    if(cookie)headers.cookie=cookie;
    const r=await app.fetch(new Request(origin+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),{
      DB:bindDatabase(client),migrate:()=>migrate(client),CLIENT_IP:address,HOSTEL_SETUP_TOKEN:setup,HOSTEL_STUDENT_INVITE:invite,
    });
    const value=await r.json();
    assert.equal(r.status,expected,JSON.stringify(value));
    return {value,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  const admin={name:'Test Administrator',email:'administrator@example.test'};
  await call('/setup',{...admin,setup:'wrong'},null,403);
  const a=(await call('/setup',{...admin,setup},null,201)).value.accessCode;
  await call('/setup',{...admin,setup},null,409);
  await call('/dashboard',null,null,401);
  const adminCookie=(await call('/login',{email:admin.email,accessCode:a})).cookie;
  await call('/register',{name:'Denied',email:'denied@example.test',invite:'wrong'},null,403);
  const createstudent=async (name)=>{
    const email=name.toLowerCase()+'@example.test';
    const {value}=await call('/register',{name,email,invite},null,201,'192.0.2.2');
    const {cookie}=await call('/login',{email,accessCode:value.accessCode},null,200,'192.0.2.2');
    return {email,accessCode:value.accessCode,cookie};
  };
  const student=await createstudent('Alice'), other=await createstudent('Bob');
  await call('/rooms',{label:'R-10',capacity:1},student.cookie,403);
  await call('/rooms',{label:'R-10',capacity:1},adminCookie,403,'192.0.2.1','https://untrusted.example.test');
  await call('/rooms',{label:'R-10',capacity:1},adminCookie);
  let d=(await call('/dashboard',null,adminCookie)).value;
  const aid=d.students.find(x=>x.name==='Alice').user_id,bid=d.students.find(x=>x.name==='Bob').user_id,bed=d.beds[0].id;
  await call('/assign',{student:aid,bed},adminCookie);
  await call('/assign',{student:bid,bed},adminCookie,409);
  await call('/complaints',{description:'Synthetic maintenance issue'},student.cookie,201);
  d=(await call('/dashboard',null,adminCookie)).value;
  await call('/complaint-response',{id:d.complaints[0].id,status:'Resolved',response:'Synthetic test reply'},adminCookie);
  await call('/notices',{title:'Notice',message:'Synthetic announcement'},adminCookie);
  await call('/rent',{student:aid,month:'2027-01',amount:100,status:'Pending'},adminCookie);

  client.close(); client=createClient({url});
  const independent=(await call('/login',{email:student.email,accessCode:student.accessCode},null,200,'192.0.2.3')).cookie;
  d=(await call('/dashboard',null,independent)).value;
  assert.equal(d.students[0].room,'R-10');
  assert.equal(d.complaints[0].status,'Resolved');
  assert.equal(d.notices.length,1);
  assert.equal(d.rent[0].amount,100);
  d=(await call('/dashboard',null,other.cookie)).value;
  assert.equal(d.complaints.length,0);
  assert.equal(d.rent.length,0);
  assert.equal(d.students[0].room,null);
  assert.equal(d.notices.length,1);
  const rotated=(await call('/rotate-code',{},independent)).value.accessCode;
  assert.notEqual(rotated,student.accessCode);
  await call('/dashboard',null,student.cookie,401);
  await call('/login',{email:student.email,accessCode:student.accessCode},null,401,'192.0.2.4');
  await call('/login',{email:student.email,accessCode:rotated},null,200,'192.0.2.4');
  await call('/logout',{},independent);
  await call('/dashboard',null,independent,401);
});
