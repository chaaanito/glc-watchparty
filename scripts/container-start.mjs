import {spawn,execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {TorrentManager} from '../src/torrents.js';

const rpcUrl = 'http://127.0.0.1:9091/transmission/rpc';
const int = (value, name, min, max) => {
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value)<min || Number(value)>max) throw Error(`Invalid ${name}`);
  return Number(value);
};
export function runtimeConfig(env) {
  const enabled=env.TORRENTS_ENABLED??'false';
  const mode=env.TORRENT_IMPORT_MODE??'ro';
  const direct=env.TORRENT_DOWNLOAD_DIRECT??'false',autoScan=env.TORRENT_AUTO_SCAN??'true';
  if(!['true','false'].includes(direct)||!['true','false'].includes(autoScan))throw Error('TORRENT_DOWNLOAD_DIRECT and TORRENT_AUTO_SCAN must be true or false');
  if(enabled==='true'&&direct==='true'&&mode!=='rw')throw Error('Direct downloads require TORRENT_IMPORT_MODE=rw');
  if (!['true','false'].includes(enabled)) throw Error('TORRENTS_ENABLED must be true or false');
  if (!['ro','rw'].includes(mode)) throw Error('TORRENT_IMPORT_MODE must be ro or rw');
  const config={enabled:enabled==='true',mode,direct:direct==='true',autoScan:autoScan==='true',user:env.TORRENT_RPC_USER||'glc',password:env.TORRENT_RPC_PASSWORD||'',uid:1000,gid:1000,downloadLimit:0,uploadLimit:0};
  if(config.enabled){
    config.uid=int(env.TORRENT_PUID||'1000','TORRENT_PUID',1,2147483647);
    config.gid=int(env.TORRENT_PGID||'1000','TORRENT_PGID',1,2147483647);
    config.downloadLimit=int(env.TORRENT_DOWNLOAD_LIMIT_KBPS||'0','TORRENT_DOWNLOAD_LIMIT_KBPS',0,10000000);
    config.uploadLimit=int(env.TORRENT_UPLOAD_LIMIT_KBPS||'0','TORRENT_UPLOAD_LIMIT_KBPS',0,10000000);
    if(!/^[A-Za-z0-9_.-]{1,64}$/.test(config.user)||config.password.length<12||config.password.startsWith('{')||/[\x00-\x1f\x7f]/.test(config.password))throw Error('Set a valid TORRENT_RPC_USER and TORRENT_RPC_PASSWORD (12+ characters, no control characters or leading {)');
  }
  return config;
}
export function transmissionSettings(previous,c) {
  // 4.x accepts legacy setting names. Drop snake_case aliases of forced keys.
  const forced={
    'rpc-enabled':true,'rpc-bind-address':'127.0.0.1','rpc-port':9091,'rpc-url':'/transmission/',
    'rpc-authentication-required':true,'rpc-username':c.user,'rpc-password':c.password,
    'rpc-whitelist-enabled':true,'rpc-whitelist':'127.0.0.1','rpc-host-whitelist-enabled':true,'rpc-host-whitelist':'localhost,127.0.0.1',
    'download-dir':c.direct?'/app/movie-import/.incomplete':'/downloads','incomplete-dir':c.direct?'/app/movie-import/.incomplete':'/downloads/incomplete','incomplete-dir-enabled':!c.direct,'rename-partial-files':true,
    'watch-dir-enabled':false,'script-torrent-added-enabled':false,'script-torrent-done-enabled':false,'script-torrent-done-seeding-enabled':false,
    'peer-port':51413,'peer-port-random-on-start':false,'port-forwarding-enabled':false,
    'speed-limit-down-enabled':c.downloadLimit>0,'speed-limit-down':c.downloadLimit,
    'speed-limit-up-enabled':c.uploadLimit>0,'speed-limit-up':c.uploadLimit,
    'alt-speed-enabled':false,'alt-speed-time-enabled':false,'umask':63
  };
  const out={...previous};
  for(const [key,value] of Object.entries(forced)){delete out[key.replaceAll('-','_')];out[key]=value;}
  return out;
}
export function appEnvironment(env,c){return {...env,TORRENTS_ENABLED:String(c.enabled),TORRENT_RPC_URL:rpcUrl,TORRENT_RPC_USER:c.user,TORRENT_RPC_PASSWORD:c.password,TORRENT_REMOTE_DIR:'/downloads',TORRENT_LOCAL_DIR:'/downloads',MEDIA_DELETE_MOVIES_DIR:c.mode==='rw'?'/app/movie-import':'',MEDIA_DELETE_ANIME_DIR:c.mode==='rw'?'/app/anime-import':'',TORRENT_ANIME_IMPORT_DIR:c.enabled&&c.mode==='rw'?'/app/anime-import':'',TORRENT_ANIME_DIRECT_ROOT:'/app/anime-import',TORRENT_ANIME_DIRECT_READY:String(c.animeDirectReady===true),MEDIA_DELETE_TV_DIR:c.mode==='rw'?'/app/tv-import':'',TORRENT_IMPORT_DIR:c.enabled&&c.mode==='rw'?'/app/movie-import':'',TORRENT_TV_IMPORT_DIR:c.enabled&&c.mode==='rw'?'/app/tv-import':'',TORRENT_TV_DIRECT_ROOT:'/app/tv-import',TORRENT_TV_DIRECT_READY:String(c.tvDirectReady===true),TORRENT_DOWNLOAD_DIRECT:String(c.enabled&&c.direct),TORRENT_AUTO_SCAN:String(c.autoScan),TORRENT_DIRECT_ROOT:'/app/movie-import'};}
export function daemonEnvironment(env){return {PATH:'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',HOME:'/config',TZ:env.TZ||'UTC',LANG:'C.UTF-8',TR_SAVE_VERSION_FORMAT:'4'};}
// Only these local named-volume roots are changed, never the NAS media mounts.
async function privateDirectory(dir,uid=0,gid=0){await fs.mkdir(dir,{recursive:true});if(!(await fs.lstat(dir)).isDirectory())throw Error(`Expected a directory: ${dir}`);await fs.chown(dir,0,0);await fs.chmod(dir,0o700);if(uid!==0||gid!==0)await fs.chown(dir,uid,gid);}
const daemonArgs=c=>[`--reuid=${c.uid}`,`--regid=${c.gid}`,'--clear-groups','--bounding-set=-all','--inh-caps=-all','--ambient-caps=-all','--no-new-privs'];
// Test the mounted filesystem as the actual unprivileged Transmission user.
// Never chown or chmod a library root (or its existing children).
export function prepareDirect(c,root='/app/movie-import'){
  const check=`const fs=require('node:fs'),path=require('node:path');const root=process.argv[1],stage=path.join(root,'.incomplete');if(fs.realpathSync(root)!==root)throw Error('Movie root must not be a symlink');try{fs.mkdirSync(stage,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}if(!fs.lstatSync(stage).isDirectory()||fs.realpathSync(stage)!==stage)throw Error('Unsafe incomplete directory');for(const dir of [root,stage]){const probe=fs.mkdtempSync(path.join(dir,'.watch-party-write-test-'));fs.rmdirSync(probe);}`;
  try{execFileSync('setpriv',[...daemonArgs(c),process.execPath,'-e',check,root],{env:daemonEnvironment(process.env),stdio:'pipe'});}catch{throw Error('Direct download folder is not writable by TORRENT_PUID/TORRENT_PGID, or .incomplete is unsafe. Check host media path permissions; no ownership was changed.');}
}
async function prepare(c){
  await privateDirectory('/app/data');await privateDirectory('/app/cache');
  if(!c.enabled)return;
  await privateDirectory('/config',c.uid,c.gid);await privateDirectory('/downloads',c.uid,c.gid);await privateDirectory('/downloads/incomplete',c.uid,c.gid);
  if(c.direct){prepareDirect(c);try{prepareDirect(c,'/app/tv-import');c.tvDirectReady=true;}catch(e){c.tvDirectReady=false;console.warn('TV direct downloads unavailable:',e.message);}try{prepareDirect(c,'/app/anime-import');c.animeDirectReady=true;}catch(e){c.animeDirectReady=false;console.warn('Anime direct downloads unavailable:',e.message);}}
  const file='/config/settings.json';let old={};
  try{if(!(await fs.lstat(file)).isFile())throw Error('Transmission settings must be a regular file');old=JSON.parse(await fs.readFile(file,'utf8'));if(!old||typeof old!=='object'||Array.isArray(old))throw Error('Invalid Transmission settings');}catch(e){if(e.code!=='ENOENT')throw e;}
  const tmp=`/config/.glc-settings-${randomUUID()}`;
  try{await fs.writeFile(tmp,JSON.stringify(transmissionSettings(old,c),null,2)+'\n',{mode:0o600,flag:'wx'});await fs.chown(tmp,c.uid,c.gid);await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}
}
// A daemon or API exit causes Docker to restart the whole service. On a normal
// stop, forward SIGTERM to both children and give SQLite/Transmission time to flush.
export function supervisor({spawnFn=spawn,timeout=35000}={}) {
  const children=new Map();let stopping=false,reason=null,resolveStop;
  const stopped=new Promise(r=>{resolveStop=r;});
  const stop=(why='signal')=>{if(stopping)return;stopping=true;reason=why;for(const child of children.keys()){try{child.kill('SIGTERM');}catch{}}resolveStop(why);};
  const launch=(name,cmd,args,env)=>{
    if(stopping)throw Error('Container is stopping');
    const child=spawnFn(cmd,args,{env,stdio:'inherit'});
    let done;const ended=new Promise(r=>{done=r;});children.set(child,ended);
    const finish=()=>{if(!children.has(child))return;children.delete(child);done();if(!stopping){console.error(`${name} stopped unexpectedly`);stop('failure');}};
    child.once('error',finish);child.once('exit',finish);return child;
  };
  const wait=async()=>{await stopped;const pending=Promise.all([...children.values()]);let timer;try{await Promise.race([pending,new Promise(r=>{timer=setTimeout(r,timeout);})]);}finally{clearTimeout(timer);}for(const child of children.keys()){try{child.kill('SIGKILL');}catch{}}return reason==='signal'?0:1;};
  return {launch,stop,wait,stopped,get stopping(){return stopping;}};
}
async function main(){
  const s=supervisor();for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>s.stop('signal'));
  try{
    const c=runtimeConfig(process.env);await prepare(c);
    if(c.enabled&&!s.stopping){
      s.launch('Transmission','setpriv',[...daemonArgs(c),'transmission-daemon','-f','-g','/config'],daemonEnvironment(process.env));
      const rpc=new TorrentManager({torrents:true,torrentRpc:rpcUrl,torrentUser:c.user,torrentPassword:c.password});
      // Confirm the local RPC is actually usable before accepting API requests.
      const deadline=Date.now()+45000;let ready=false;
      while(!s.stopping&&Date.now()<deadline){try{await rpc.rpc('session-get');ready=true;break;}catch{await Promise.race([delay(500),s.stopped]);}}
      if(!ready&&!s.stopping)throw Error('Transmission RPC did not become ready; check its logs and staging-volume ownership');
      if(ready&&!s.stopping){
        const response=await fetch(rpcUrl,{method:'POST',headers:{'Content-Type':'application/json','X-Transmission-Session-Id':rpc.session},body:JSON.stringify({method:'session-get'}),redirect:'error',signal:AbortSignal.timeout(5000)});
        const status=response.status;await response.body?.cancel();
        if(status!==401)throw Error('Transmission RPC authentication check failed');
        console.log('Transmission ready on private localhost RPC');
      }
    }
    if(!s.stopping)s.launch('Watch Party','setpriv',['--bounding-set=-chown,-setuid,-setgid,-setpcap,-kill','--inh-caps=-all','--ambient-caps=-all','--no-new-privs',process.execPath,'src/server.js'],appEnvironment(process.env,c));
  }catch(e){console.error('Startup failed:',e.message);s.stop('failure');}
  return s.wait();
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await main();
