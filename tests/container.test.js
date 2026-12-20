import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {spawn} from 'node:child_process';
import {runtimeConfig,transmissionSettings,appEnvironment,daemonEnvironment,supervisor,prepareDirect} from '../scripts/container-start.mjs';
const credentials={TORRENTS_ENABLED:'true',TORRENT_RPC_USER:'glc',TORRENT_RPC_PASSWORD:'examplePassword123',TORRENT_IMPORT_MODE:'rw'};
test('single-container configuration: safe defaults, forced localhost RPC, opt-in imports and isolated daemon environment',()=>{
  const disabled=runtimeConfig({});assert.equal(disabled.enabled,false);assert.equal(disabled.mode,'ro');
  assert.equal(appEnvironment({TORRENT_IMPORT_DIR:'/old'},disabled).TORRENT_IMPORT_DIR,'');assert.equal(appEnvironment({},disabled).MEDIA_DELETE_MOVIES_DIR,'');assert.equal(appEnvironment({},runtimeConfig({TORRENT_IMPORT_MODE:'rw'})).MEDIA_DELETE_TV_DIR,'/app/tv-import');assert.equal(appEnvironment({},runtimeConfig({TORRENT_IMPORT_MODE:'rw'})).MEDIA_DELETE_MOVIES_DIR,'/app/movie-import');
  for(const env of [{TORRENTS_ENABLED:'yes'},{TORRENT_IMPORT_MODE:'bad'},{...credentials,TORRENT_RPC_PASSWORD:'short'},{...credentials,TORRENT_PUID:'0'},{...credentials,TORRENT_RPC_USER:'bad:user'},{...credentials,TORRENT_DOWNLOAD_LIMIT_KBPS:'-1'}])assert.throws(()=>runtimeConfig(env));
  const c=runtimeConfig({...credentials,TORRENT_DOWNLOAD_LIMIT_KBPS:'2000'});
  const e=appEnvironment({...credentials,TORRENT_RPC_URL:'http://transmission:9091/transmission/rpc',TORRENT_REMOTE_DIR:'/wrong'},c);
  assert.equal(e.TORRENT_RPC_URL,'http://127.0.0.1:9091/transmission/rpc');assert.equal(e.TORRENT_REMOTE_DIR,'/downloads');assert.equal(e.TORRENT_IMPORT_DIR,'/app/movie-import');
  assert.equal(appEnvironment(credentials,runtimeConfig({...credentials,TORRENT_IMPORT_MODE:'ro'})).TORRENT_IMPORT_DIR,'');
  const old={'rpc_bind_address':'0.0.0.0','rpc-authentication-required':false,'rpc_password':'old','watch-dir-enabled':true,'peer-limit-global':90};
  const settings=transmissionSettings(old,c);
  assert.equal(settings['rpc-bind-address'],'127.0.0.1');assert.equal(settings['rpc-authentication-required'],true);assert.equal(settings['rpc-whitelist'],'127.0.0.1');assert.equal(settings['rpc-password'],credentials.TORRENT_RPC_PASSWORD);
  assert.equal(settings.rpc_bind_address,undefined);assert.equal(settings.rpc_password,undefined);assert.equal(settings['watch-dir-enabled'],false);assert.equal(settings['port-forwarding-enabled'],false);assert.equal(settings['peer-limit-global'],90);
  assert.equal(settings['speed-limit-down-enabled'],true);assert.equal(settings['speed-limit-down'],2000);
  const denv=daemonEnvironment({...credentials,BOOTSTRAP_ADMIN_PASSWORD:'secret',TMDB_API_KEY:'secret',TZ:'Asia/Manila'});assert.equal(denv.TORRENT_RPC_PASSWORD,undefined);assert.equal(denv.BOOTSTRAP_ADMIN_PASSWORD,undefined);assert.equal(denv.TZ,'Asia/Manila');
});
class FakeChild extends EventEmitter{signals=[];kill(signal){this.signals.push(signal);queueMicrotask(()=>this.emit('exit',0,signal));return true;}}
test('supervisor forwards shutdown and fails closed if either process exits',async()=>{
  let s=supervisor({spawnFn:()=>new FakeChild(),timeout:100});const a=s.launch('api','mock',[],{}),b=s.launch('daemon','mock',[],{});s.stop('signal');assert.equal(await s.wait(),0);assert.deepEqual(a.signals,['SIGTERM']);assert.deepEqual(b.signals,['SIGTERM']);
  s=supervisor({spawnFn:()=>new FakeChild(),timeout:100});const api=s.launch('api','mock',[],{}),daemon=s.launch('daemon','mock',[],{});daemon.emit('exit',1,null);assert.equal(await s.wait(),1);assert.deepEqual(api.signals,['SIGTERM']);assert.throws(()=>s.launch('other','mock',[],{}));
});
test('supervisor terminates a real child process on shutdown',async()=>{
  const s=supervisor({timeout:1000});const child=s.launch('fixture',process.execPath,['-e','setInterval(()=>{},1000)'],process.env);await once(child,'spawn');s.stop('signal');assert.equal(await s.wait(),0);assert.ok(child.signalCode==='SIGTERM'||child.exitCode===0);
});

test('direct mode requires explicit writable mount and preserves legacy mode',()=>{
 assert.throws(()=>runtimeConfig({...credentials,TORRENT_IMPORT_MODE:'ro',TORRENT_DOWNLOAD_DIRECT:'true'}),/require/);
 assert.throws(()=>runtimeConfig({...credentials,TORRENT_DOWNLOAD_DIRECT:'yes'}));
 const c=runtimeConfig({...credentials,TORRENT_DOWNLOAD_DIRECT:'true'});assert.equal(c.direct,true);assert.equal(c.autoScan,true);const s=transmissionSettings({},c);assert.equal(s['download-dir'],'/app/movie-import/.incomplete');assert.equal(s['incomplete-dir-enabled'],false);assert.equal(s['rename-partial-files'],true);const e=appEnvironment({},c);assert.equal(e.TORRENT_DIRECT_ROOT,'/app/movie-import');assert.equal(e.TORRENT_REMOTE_DIR,'/downloads');assert.equal(e.TORRENT_IMPORT_DIR,'/app/movie-import');assert.equal(e.TORRENT_DOWNLOAD_DIRECT,'true');assert.equal(transmissionSettings({},runtimeConfig(credentials))['download-dir'],'/downloads');
});

import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
test('direct mount probe uses daemon UID without changing existing library ownership', {skip:process.getuid?.()!==0},async t=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wp-permissions-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const root=path.join(dir,'movies');await fs.chmod(dir,0o755);await fs.mkdir(root);const existing=path.join(root,'Existing.mp4');await fs.writeFile(existing,'fixture');const before=await fs.stat(existing);const c=runtimeConfig({...credentials,TORRENT_DOWNLOAD_DIRECT:'true'});assert.throws(()=>prepareDirect(c,root),/not writable/);await fs.chown(root,c.uid,c.gid);prepareDirect(c,root);const after=await fs.stat(existing);assert.equal(after.uid,before.uid);assert.equal(after.mode,before.mode);assert.equal((await fs.stat(path.join(root,'.incomplete'))).uid,c.uid);assert.deepEqual(await fs.readdir(path.join(root,'.incomplete')),[]);await fs.rmdir(path.join(root,'.incomplete'));await fs.symlink(dir,path.join(root,'.incomplete'));assert.throws(()=>prepareDirect(c,root),/unsafe/);});
