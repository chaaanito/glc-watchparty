import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {openDB} from '../src/db.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('receiver discovery, session authorization, commands, room protection and logout', {timeout:30000}, async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wp-chat-'));const movies=path.join(dir,'movies'),tv=path.join(dir,'tv'),data=path.join(dir,'data');await fs.mkdir(movies);await fs.mkdir(tv);await fs.writeFile(path.join(movies,'Example (2020).mp4'),'fixture');
 const sock=http.createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));let child,logs='';
 async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();const timeout=setTimeout(()=>child.kill('SIGKILL'),3000);await done;clearTimeout(timeout);}}
 t.after(async()=>{await stop();await fs.rm(dir,{recursive:true,force:true});});
 async function api(p,token,body){const r=await fetch(`http://127.0.0.1:${port}/api/v1${p}`,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(4000)});return {status:r.status,data:await r.json()};}
 async function start(){child=spawn(process.execPath,['src/server.js'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:data,CACHE_DIR:path.join(dir,'cache'),MEDIA_MOVIES_PATH:movies,MEDIA_TV_PATH:tv,BOOTSTRAP_ADMIN_USER:'admin',BOOTSTRAP_ADMIN_PASSWORD:'admin6',REGISTRATION_MODE:'open',TMDB_API_KEY:'',TORRENTS_ENABLED:'false',SCAN_INTERVAL_MINUTES:'0',BACKUP_INTERVAL_HOURS:'0',HLS_PREPACKAGE:'false',ALLOW_INSECURE_LAN:'true',PUBLIC_SERVER_URL:'',LIVE_ALLOWED_HOSTS:'example.test'},stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);for(let i=0;i<100;i++){try{if((await api('/server/info')).status===200)return;}catch{}await wait(50);}assert.fail(logs);}
 await start();const admin=(await api('/login',null,{username:'admin',password:'admin6'})).data.token;assert(admin);let library;for(let i=0;i<60;i++){library=(await api('/library',admin)).data;if(library.items?.length)break;await wait(50);}assert.equal(library.items.length,1);const mediaId=library.items[0].id;
 const tvToken=(await api('/login',null,{username:'admin',password:'admin6'})).data.token;
 await api('/register',null,{username:'other',password:'other6'});const other=(await api('/login',null,{username:'other',password:'other6'})).data.token;
 assert.equal((await api('/receivers')).status,401);
 const reg=await api('/receivers',tvToken,{name:'Living room TV'});assert.equal(reg.status,201);const id=reg.data.id,base='/receivers/'+id;
 assert.equal((await api('/receivers',admin)).data[0].name,'Living room TV');assert.deepEqual((await api('/receivers',other)).data,[]);assert.deepEqual((await api('/receivers',tvToken)).data,[]);
 assert.equal((await api(base+'/poll',admin,{status:{state:'idle'}})).status,404);assert.equal((await api(base+'/command',other,{action:'play',type:'vod',mediaId})).status,404);assert.equal((await api(base+'/command',tvToken,{action:'play',type:'vod',mediaId})).status,404);
 assert.equal((await api(base+'/command',admin,{action:'play',type:'vod',mediaId:'missing'})).status,404);assert.equal((await api(base+'/command',admin,{action:'play',type:'vod',mediaId,position:42})).status,202);assert.equal((await api(base+'/command',admin,{action:'stop'})).status,409);
 let poll=await api(base+'/poll',tvToken,{status:{state:'idle'}});assert.equal(poll.data.command.mediaId,mediaId);assert.equal(poll.data.command.position,42);let cmd=poll.data.command.id;
 poll=await api(base+'/poll',tvToken,{status:{state:'playing',type:'vod',position:42,duration:100},ack:cmd,result:'Playback requested'});assert.equal(poll.data.command,null);assert.equal((await api('/receivers',admin)).data[0].status.position,42);
 assert.equal((await api(base+'/command',admin,{action:'seek',position:52})).status,202);poll=await api(base+'/poll',tvToken,{status:{state:'playing',type:'vod'}});assert.equal(poll.data.command.position,52);cmd=poll.data.command.id;
 await api(base+'/poll',tvToken,{status:{state:'idle'},ack:cmd});
 const channel=(await api('/admin/channels',admin,{name:'Fixture channel',url:'http://example.test/live.m3u8'})).data.id;assert(channel);
 assert.equal((await api(base+'/command',admin,{action:'play',type:'live',mediaId:channel,position:44})).status,202);poll=await api(base+'/poll',tvToken,{status:{state:'idle'}});assert.equal(poll.data.command.type,'live');assert.equal(poll.data.command.position,0);cmd=poll.data.command.id;
 await api(base+'/poll',tvToken,{status:{state:'playing',type:'live'},ack:cmd});assert.equal((await api(base+'/command',admin,{action:'seek',position:10})).status,400);
 await api(base+'/poll',tvToken,{status:{state:'room'}});assert.equal((await api(base+'/command',admin,{action:'stop'})).status,409);
 const room=(await api('/rooms',admin,{name:'Party',mediaType:'vod',mediaId})).data;const guest=(await api('/rooms/guest',null,{invite:room.invite})).data.token;assert.equal((await api('/receivers',guest)).status,403);assert.equal((await api('/receivers',guest,{name:'Guest'})).status,403);
 await api('/logout',tvToken,{});assert.deepEqual((await api('/receivers',admin)).data,[]);
});
