import {createClient} from '@libsql/client/web';
import app from '../PROJECT/hosted-release/application.mjs';
import {bindDatabase,migrate} from '../PROJECT/hosted-release/libsql.mjs';

const client=process.env.TURSO_DATABASE_URL&&process.env.TURSO_AUTH_TOKEN
  ? createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN})
  : undefined;

export default async function handler(req,res){
  const host=req.headers.host;
  if(!host||!/^[a-z0-9.-]+$/i.test(host))return res.status(400).json({error:'Invalid request host.'});
  const origin='https://'+host, raw=new URL(req.url,origin), action=raw.searchParams.get('action');
  if(!action||!/^[a-z-]{1,32}$/.test(action))return res.status(404).json({error:'Not found.'});
  const headers=new Headers();
  for(const key of ['origin','cookie','content-type'])if(typeof req.headers[key]==='string')headers.set(key,req.headers[key]);
  let body;
  if(req.method==='POST'){
    body=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body:JSON.stringify(req.body);
    if(!body){const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>16384)return res.status(413).json({error:'Request too large.'});chunks.push(chunk);}body=Buffer.concat(chunks);}
    if(Buffer.byteLength(body)>16384)return res.status(413).json({error:'Request too large.'});
  }
  const response=await app.fetch(new Request(origin+'/'+action,{method:req.method,headers,body}),{
    DB:client&&bindDatabase(client),
    migrate:()=>migrate(client),
    // Vercel supplies this header; a missing address uses a shared limit.
    CLIENT_IP:typeof req.headers['x-vercel-forwarded-for']==='string'?req.headers['x-vercel-forwarded-for'].split(',')[0].trim():undefined,
    HOSTEL_SETUP_TOKEN:process.env.HOSTEL_SETUP_TOKEN,
    HOSTEL_STUDENT_INVITE:process.env.HOSTEL_STUDENT_INVITE,
    HOSTEL_SYNTHETIC_ONLY:process.env.HOSTEL_SYNTHETIC_ONLY,
  });
  for(const [key,value] of response.headers)res.setHeader(key,value);
  return res.status(response.status).end(Buffer.from(await response.arrayBuffer()));
}
