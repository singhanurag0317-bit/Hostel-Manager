import {app} from './server.mjs';
import {umask} from 'node:process';
umask(0o077);
const port=Number(process.env.PORT??3077);
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('Invalid port.');
const origin='http://127.0.0.1:'+port;
const file=process.env.HOSTEL_DB;if(!file||file===':memory:')throw Error('Set HOSTEL_DB to a path outside the checkout.');
if(process.argv[2]==='provision-admin'){
 let data='';for await(const chunk of process.stdin){data+=chunk;if(data.length>4096)throw Error('Input too large.');}
 const service=app({file,origin});try{service.provisionAdmin(JSON.parse(data));console.log('Administrator provisioned.');}catch{process.exitCode=1;console.error('Could not provision administrator. Check inputs and whether the email already exists.');}finally{service.close();}
}else if(process.argv.length===2){const service=app({file,origin});service.server.listen(port,'127.0.0.1',()=>console.log(origin));}
else throw Error('Unknown command.');
