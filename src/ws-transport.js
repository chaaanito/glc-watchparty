import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {assert} from './security.js';

// A narrow RPC tunnel to the existing authorization/lease handlers. No arbitrary
// proxying, no public loopback endpoint, no HTTP header injection by clients.
const MAX_BODY=2*1024*1024, BLOCK=256*1024, MAX_PENDING=8;
const scopes={control:/^\/api\/(?:health$|v1\/)/,media:/^\/stream\/[\w-]{43}\//,events:/^\/api\/v1\/rooms\/[\w-]+\/events$/,files:/^\/api\/v1\/admin\/files\//,assets:/^\/(?:artwork|local-art)\//};
export function validateRequest(scope,m){
 assert(m&&Number.isSafeInteger(m.id)&&m.id>0&&m.id<=0xffffffff,400,'Invalid request ID');
 assert(typeof m.path==='string'&&m.path.length<=8192&&m.path.startsWith('/')&&!m.path.startsWith('//')&&!/[\\\x00-\x20\x7f#]/.test(m.path),400,'Invalid request path');
 const url=new URL(m.path,'http://local.invalid');assert(url.origin==='http://local.invalid'&&url.pathname+url.search===m.path&&scopes[scope]?.test(url.pathname),403,'Resource outside transport scope');
 const method=m.method||'GET';assert(['GET','HEAD','POST','DELETE'].includes(method),405,'Invalid request method');assert(scope==='control'||scope==='files'||['GET','HEAD'].includes(method),405,'Invalid method for scope');
 const headers={};assert(!m.headers||typeof m.headers==='object'&&!Array.isArray(m.headers),400,'Invalid headers');
 for(const [k,v] of Object.entries(m.headers||{})){const name=k.toLowerCase();assert(['authorization','x-glc-profile','content-type','range'].includes(name)&&typeof v==='string'&&v.length<=1024&&!/[\x00-\x1f\x7f]/.test(v),400,'Invalid request header');headers[name]=v;}
 assert(!m.binary||scope==='files'&&method==='POST'&&/^\/api\/v1\/admin\/files\/uploads\/[a-f0-9-]{36}\/chunk$/.test(url.pathname)&&headers['content-type']==='application/octet-stream',400,'Invalid binary upload');
 assert(m.body==null||typeof m.body==='string'&&Buffer.byteLength(m.body)<=MAX_BODY,413,'Request too large');assert(!m.binary||m.body==null,400,'Ambiguous body');assert(!['GET','HEAD'].includes(method)||m.body==null&&!m.binary,400,'Unexpected request body');
 return {id:m.id,path:m.path,method,headers,body:m.body,binary:!!m.binary};
}
const send=(ws,data,binary=false)=>new Promise((resolve,reject)=>{if(ws.readyState!==1)return reject(Error('Connection closed'));if(ws.bufferedAmount>2*1024*1024)return reject(Error('Slow connection'));ws.send(data,{binary},e=>e?reject(e):resolve());});
const sendJSON=(ws,m)=>send(ws,JSON.stringify(m));
// Exported independently so flow control and cancellation can be tested without
// loading the external WebSocket package in an offline test environment.
export function servePeer(ws,scope,dispatch){
 const pending=new Map();let closed=false;
 const cleanup=p=>{if(pending.get(p.id)===p)pending.delete(p.id);clearTimeout(p.timer);p.ack?.reject(Error('Cancelled'));p.ack=null;p.req?.destroy();p.res?.destroy();};
 const fail=(id,e)=>{if(!closed)void sendJSON(ws,{op:'error',id,status:e.status||502,error:e.status?e.message:'Transport interrupted'}).catch(()=>ws.terminate());};
 async function run(p,body){try{
   const r=await dispatch(p,body,req=>p.req=req);if(pending.get(p.id)!==p){r.destroy();return;}p.res=r;clearTimeout(p.timer);const headers={};for(const k of ['content-type','content-length','content-range','accept-ranges','cache-control'])if(r.headers[k]!=null)headers[k]=String(r.headers[k]);
   await sendJSON(ws,{op:'head',id:p.id,status:r.statusCode,headers});let seq=0;
   async function block(part){if(pending.get(p.id)!==p)throw Error('Cancelled');const frame=Buffer.allocUnsafe(8+part.length);frame.writeUInt32BE(p.id);frame.writeUInt32BE(++seq,4);part.copy(frame,8);
       let resolve,reject;const ack=new Promise((a,b)=>{resolve=a;reject=b;});ack.catch(()=>{});p.ack={seq,resolve,reject};const timer=setTimeout(()=>reject(Error('Transfer acknowledgement timed out')),25000);timer.unref();try{await send(ws,frame,true);await ack;}finally{clearTimeout(timer);p.ack=null;}}
   // Aggregate finite media/asset responses to a full block. Events and JSON
   // replies flush promptly rather than waiting for a block to fill.
   let carry=Buffer.alloc(0);for await(const chunk of r){if(scope==='media'||scope==='assets'){carry=carry.length?Buffer.concat([carry,chunk]):chunk;while(carry.length>=BLOCK){await block(carry.subarray(0,BLOCK));carry=carry.subarray(BLOCK);}}else for(let at=0;at<chunk.length;at+=BLOCK)await block(chunk.subarray(at,at+BLOCK));}if(carry.length)await block(carry);if(pending.get(p.id)===p)await sendJSON(ws,{op:'end',id:p.id});
 }catch(e){if(pending.get(p.id)===p)fail(p.id,e);}finally{cleanup(p);}}
 ws.on('message',(data,binary)=>{try{
   if(binary){assert(data.length>=4&&data.length<=MAX_BODY+4,400,'Invalid upload frame');const id=data.readUInt32BE(0),p=pending.get(id);assert(p?.waiting,400,'Unexpected upload block');p.waiting=false;clearTimeout(p.timer);p.timer=setTimeout(()=>{if(pending.get(p.id)===p){fail(p.id,Object.assign(Error('Request timed out'),{status:504}));cleanup(p);}},120000);p.timer.unref();void run(p,data.subarray(4));return;}
   const m=JSON.parse(data.toString('utf8'));if(m.op==='ack'){const p=pending.get(m.id);if(p?.ack?.seq===m.seq)p.ack.resolve();return;}if(m.op==='cancel'){const p=pending.get(m.id);if(p)cleanup(p);return;}
   assert(m.op==='request',400,'Invalid operation');const p=validateRequest(scope,m);assert(!pending.has(p.id)&&pending.size<MAX_PENDING,429,'Too many pending requests');pending.set(p.id,p);p.waiting=p.binary;p.timer=setTimeout(()=>{if(pending.get(p.id)===p){fail(p.id,Object.assign(Error('Request timed out'),{status:504}));cleanup(p);}},p.binary?15000:120000);p.timer.unref();if(!p.binary)void run(p,p.body==null?null:Buffer.from(p.body));
 }catch(e){ws.close(1008,'Invalid transport request');}});
 const close=()=>{closed=true;for(const p of pending.values())cleanup(p);};ws.on('close',close);ws.on('error',close);
 return close;
}
export async function attachWebSockets(server,handler,c,originFor){
 let WebSocketServer;try{({WebSocketServer}=await import('ws'));}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;console.warn('WebSocket dependency unavailable; HTTPS mode only');return null;}
 const tickets=new Map();const local=http.createServer((req,res)=>{const ticket=req.headers['x-wp-relay-ticket'],meta=tickets.get(ticket);tickets.delete(ticket);if(!meta){res.writeHead(403);res.end();return;}delete req.headers['x-wp-relay-ticket'];req.headers.host=meta.host;if(meta.origin)req.headers.origin=meta.origin;req.headers['x-forwarded-proto']=meta.secure?'https':'http';Object.defineProperty(req.socket,'remoteAddress',{value:meta.address,configurable:true});if(meta.secure)Object.defineProperty(req.socket,'encrypted',{value:true,configurable:true});req.wpWebSocket=true;return handler(req,res);});
 local.requestTimeout=120000;await new Promise((resolve,reject)=>{local.once('error',reject);local.listen(0,'127.0.0.1',resolve);});local.unref();
 const wss=new WebSocketServer({noServer:true,maxPayload:MAX_BODY+4096,perMessageDeflate:false});
 server.on('upgrade',(req,socket,head)=>{try{const scope=req.url?.match(/^\/ws\/(control|media|events|files|assets)$/)?.[1];assert(scope,404,'Not found');const address=req.socket.remoteAddress,secure=!!(req.socket.encrypted||c.trustProxy&&req.headers['x-forwarded-proto']==='https'),origin=req.headers.origin;const expected=originFor(req);assert(secure||c.insecure||['127.0.0.1','::1','::ffff:127.0.0.1'].includes(address),403,'HTTPS required');assert(origin&&(origin===expected||c.cors.includes(origin)),403,'Origin not allowed');assert(wss.clients.size<200,503,'Connection capacity reached');assert([...wss.clients].filter(x=>x.wpAddress===address).length<60,429,'Connection limit reached');
   wss.handleUpgrade(req,socket,head,ws=>{ws.wpAddress=address;ws.alive=true;ws.on('pong',()=>ws.alive=true);servePeer(ws,scope,(p,body,onRequest)=>new Promise((resolve,reject)=>{const ticket=randomBytes(24).toString('hex');tickets.set(ticket,{address,secure,host:req.headers.host,origin});const headers={...p.headers,'x-wp-relay-ticket':ticket,'accept-encoding':'identity',connection:'close'};if(body)headers['content-length']=body.length;const q=http.request({hostname:'127.0.0.1',port:local.address().port,path:p.path,method:p.method,headers,agent:false},resolve);onRequest(q);q.once('error',reject);q.once('close',()=>tickets.delete(ticket));q.setTimeout(120000,()=>q.destroy(Error('Upstream timeout')));q.end(body||undefined);}));});
 }catch(e){socket.end(`HTTP/1.1 ${e.status||400} Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);}});
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},25000);heartbeat.unref();
 return {close(){clearInterval(heartbeat);for(const ws of wss.clients)ws.terminate();wss.close();local.closeAllConnections();local.close();tickets.clear();}};
}
