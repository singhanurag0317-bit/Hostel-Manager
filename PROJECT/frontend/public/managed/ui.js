const content=document.querySelector('#content'),msg=document.querySelector('#message');
function add(parent,tag,t){const el=document.createElement(tag);if(t!==undefined)el.textContent=t;parent.append(el);return el;}
async function api(path,data){const r=await fetch('/api/hostel?action='+encodeURIComponent(path.slice(1)),data===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const v=await r.json();if(!r.ok)throw Object.assign(Error(v.error),{status:r.status});return v;}
function form(title,path,fields,done='Saved.'){
 const h=add(content,'section');add(h,'h2',title);const f=add(h,'form');
 for(const [key,label,type,options] of fields){const line=add(f,'p');const l=add(line,'label',label+' ');const el=add(line,type==='select'?'select':'input');el.name=key;el.id=path.slice(1)+'-'+key;l.htmlFor=el.id;if(type==='select'){for(const [v,t] of options){const o=add(el,'option',t);o.value=v;}}else{el.type=type;el.required=true;if(type==='password'){el.minLength=12;el.maxLength=128;}if(type==='number')el.min=1;}}
 const b=add(f,'button',title);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;msg.textContent='Working…';try{const values=Object.fromEntries(new FormData(f));for(const [k,,type] of fields){if(type==='number'||k==='student'||k==='id'||k==='bed')values[k]=values[k]===''?null:Number(values[k]);if(k==='active')values[k]=values[k]==='true';}const saved=await api(path,values);if(saved.accessCode){msg.textContent=done+" Copy your access code now. It will not be shown again: "+saved.accessCode;f.reset();}else await refresh(done);}catch(error){msg.textContent=error.message;}finally{b.disabled=false;}};
}
function list(title,lines){add(content,'h2',title);const ul=add(content,'ul');for(const line of lines.length?lines:['None yet.'])add(ul,'li',line);}
async function refresh(done=''){try{
const d=await api('/dashboard');content.replaceChildren();msg.textContent=done;add(content,'p',d.user.name+' · '+d.user.role);form('Sign out','/logout',[],'Signed out.');
form('Rotate my access code','/rotate-code',[],'New code issued. Other sessions were signed out.');
list('Student records',d.students.map(x=>x.name+' · '+(x.active?'Active':'Inactive')+' · '+(x.room?'Room '+x.room+', bed '+x.bed_label:'Not assigned')));
list('Complaints',d.complaints.map(x=>'#'+x.id+' · '+x.description+' · '+x.status+(x.response?' · '+x.response:'')));
list('Notices',d.notices.map(x=>x.title+': '+x.message));list('Rent records',d.rent.map(x=>x.month+' · ₹'+x.amount+' · '+x.status));
if(d.user.role==='student'){form('File a complaint','/complaints',[['description','Description','text']]);return;}
const students=d.students.map(x=>[x.user_id,x.name]);
list('Beds',d.beds.map(x=>'Room '+x.room+', bed '+x.label+(x.occupant?' · assigned':' · available')));
form('Create room','/rooms',[['label','Room number','text'],['capacity','Number of beds','number']]);
if(students.length){
 form('Assign or release bed','/assign',[['student','Student','select',students],['bed','Bed','select',[['','Release assignment'],...d.beds.map(x=>[x.id,x.room+' / '+x.label])]]]);
 form('Set student status','/student-status',[['student','Student','select',students],['active','Status','select',[['true','Active'],['false','Inactive']]]]);
 form('Record rent','/rent',[['student','Student','select',students],['month','Month','month'],['amount','Amount (whole rupees)','number'],['status','Status','select',['Pending','Paid','Overdue'].map(x=>[x,x])]]);
}
if(d.complaints.length)form('Reply to complaint','/complaint-response',[['id','Complaint','select',d.complaints.map(x=>[x.id,'#'+x.id+' '+x.description])],['status','Status','select',['Open','In progress','Resolved'].map(x=>[x,x])],['response','Reply','text']]);
form('Publish notice','/notices',[['title','Title','text'],['message','Message','text']]);
}catch(e){
content.replaceChildren();if(e.status!==401){msg.textContent='Could not load dashboard. Refresh to retry.';return;}
msg.textContent=done;const fields=[['email','Email','email'],['accessCode','Access code','password']];
if(new URLSearchParams(location.search).has('setup'))form('Initialize hosted database','/setup',[['name','Administrator name','text'],['email','Administrator email','email'],['setup','Setup token','password']],'Administrator created.');
form('Sign in','/login',fields,'Signed in.');form('Create student account','/register',[['name','Name','text'],fields[0],['invite','Invitation code','password']],'Account created. Sign in to continue.');
}}
refresh();
