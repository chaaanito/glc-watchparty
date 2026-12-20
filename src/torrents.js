import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assert,HttpError} from './security.js';
const VIDEO=/\.(mp4|mkv|m4v|mov|webm|avi|ts)$/i;
const FIELDS=['id','hashString','name','status','percentDone','rateDownload','rateUpload','eta','totalSize','errorString','downloadDir','files','metadataPercentComplete'];
const safeHash=s=>typeof s==='string'&&/^[a-f0-9]{40}$/i.test(s);
const inside=(root,file)=>file.startsWith(root+path.sep);
export class TorrentManager {
  constructor(c){this.c=c;this.session='';this.jobs=new Map();this.published=new Set();this.moves=new Map();this.moveErrors=new Map();this.polling=false;this.stopped=false;this.removing=false;this.adding=0;this.finalizingFiles=false;}
  get active(){return this.polling||this.removing||this.adding>0||[...this.jobs.values()].some(j=>j.status==='copying');}
  enabled(){assert(this.c.torrents,503,'Torrent manager is disabled');}
  async rpc(method,args={}){this.enabled();const headers={'Content-Type':'application/json',Authorization:'Basic '+Buffer.from(this.c.torrentUser+':'+this.c.torrentPassword).toString('base64')};for(let i=0;i<2;i++){let r;try{r=await fetch(this.c.torrentRpc,{method:'POST',headers:{...headers,'X-Transmission-Session-Id':this.session},body:JSON.stringify({method,arguments:args}),redirect:'error',signal:AbortSignal.timeout(8000)});}catch{throw new HttpError(502,'Download service unavailable');}if(r.status===409){this.session=r.headers.get('x-transmission-session-id')||'';await r.body?.cancel();continue;}if(!r.ok){await r.body?.cancel();throw new HttpError(502,'Download service rejected request');}let data;try{const chunks=[];let n=0;for await(const chunk of r.body){n+=chunk.length;if(n>8*1024**2)throw Error('large response');chunks.push(Buffer.from(chunk));}data=JSON.parse(Buffer.concat(chunks).toString());}catch{throw new HttpError(502,'Invalid download service response');}assert(data.result==='success',502,'Download service could not complete the operation');return data.arguments||{};}throw new HttpError(502,'Download service session negotiation failed');}
  get directRoot(){return this.c.torrentDirectRoot||'/app/movie-import';}
  get tvRoot(){return this.c.torrentTvDirectRoot||'/app/tv-import';}
  get animeRoot(){return this.c.torrentAnimeDirectRoot||'/app/anime-import';}
  get animeDirectEnabled(){return !!(this.c.torrentDirect&&this.c.torrentAnimeDirectReady&&this.c.torrentAnimeImport===this.animeRoot);}
  get stageRoot(){return path.join(this.directRoot,'.incomplete');}
  get tvDirectEnabled(){return !!(this.c.torrentDirect&&this.c.torrentTvDirectReady&&this.c.torrentTvImport===this.tvRoot);}
  rootFor(dir){if(typeof dir!=='string')return null;return [this.directRoot,this.tvRoot,this.animeRoot].find(root=>path.dirname(dir)===root||path.dirname(dir)===path.join(root,'.incomplete'))||null;}
  stageId(dir){const root=this.rootFor(dir);if(!root||path.dirname(dir)!==path.join(root,'.incomplete'))return null;const id=path.basename(dir);return /^[a-f0-9-]{36}$/i.test(id)?id:null;}
  finalId(dir){const root=this.rootFor(dir);if(!root||path.dirname(dir)!==root)return null;return path.basename(dir).match(/ \[wp-([a-f0-9-]{36})\]$/i)?.[1]||null;}
  destination(t){return this.directItem(t)?(this.rootFor(t.downloadDir)===this.animeRoot?'anime':this.rootFor(t.downloadDir)===this.tvRoot?'tv':'movies'):'downloads';}
  directItem(t){return !!(this.stageId(t.downloadDir)||this.finalId(t.downloadDir));}
  complete(t){return t.metadataPercentComplete===1&&t.percentDone===1&&![1,2].includes(t.status)&&!t.errorString&&Array.isArray(t.files)&&t.files.length>0&&t.files.every(f=>Number.isSafeInteger(f.length)&&f.length>=0&&f.bytesCompleted===f.length);}
  async filesReady(t){const root=t.downloadDir;try{if(await fs.realpath(root)!==root)return false;for(const f of t.files){if(typeof f.name!=='string'||path.posix.isAbsolute(f.name)||f.name.includes('\\')||f.name.split('/').some(x=>!x||x==='.'||x==='..'))return false;const full=path.resolve(root,f.name);if(!inside(root,full)||await fs.realpath(full)!==full)return false;const st=await fs.stat(full);if(!st.isFile()||st.size!==f.length)return false;}return true;}catch{return false;}}
  // Poll independently of the admin UI. A unique folder per torrent prevents
  // collisions between download names, and incomplete data stays hidden.
  async finalize(onDone=async()=>{}){
    if(!this.c.torrents||!this.c.torrentDirect||this.polling||this.removing||this.stopped)return;
    this.polling=true;this.finalizingFiles=true;
    try{
      const {torrents=[]}=await this.rpc('torrent-get',{fields:FIELDS});
      const done=[],hashes=new Set(torrents.map(t=>t.hashString));
      for(const collection of [this.moves,this.moveErrors,this.published])for(const hash of collection.keys())if(!hashes.has(hash))collection.delete(hash);
      for(const t of torrents){
        if(this.stopped)break;
        if(!safeHash(t.hashString)||!this.directItem(t)||!this.complete(t))continue;
        const hash=t.hashString,id=this.stageId(t.downloadDir);
        if(id){
          if(Date.now()-(this.moves.get(hash)||0)<30000)continue;
          if(!await this.filesReady(t)){this.moveErrors.set(hash,'Waiting for completed files to become accessible');continue;}
          // A random suffix is preserved from the staging directory. This keeps
          // re-added torrents and similarly named movies in independent folders.
          const name=String(t.name||'Movie').replace(VIDEO,'').replace(/[\\/\x00-\x1f\x7f<>:"|?*]/g,' ').trim().replace(/^\.+|[. ]+$/g,'').slice(0,50)||'Movie';
          const target=path.join(this.rootFor(t.downloadDir),`${name} [wp-${id}]`);
          this.moves.set(hash,Date.now());
          try{
            try{const st=await fs.lstat(target);if(!st.isDirectory()||await fs.realpath(target)!==target)throw Error('Unsafe media destination');}catch(e){if(e.code!=='ENOENT')throw e;}
            await this.rpc('torrent-set-location',{ids:[hash],location:target,move:true});
            this.moveErrors.delete(hash);
          }catch(e){this.moveErrors.set(hash,'Could not move completed files; check destination storage permissions and free space. Retrying.');console.warn('Direct download move failed:',e.message);}
        }else if(!this.published.has(hash)&&await this.filesReady(t)){
          this.moves.delete(hash);this.moveErrors.delete(hash);done.push(hash);
        }
      }
      this.finalizingFiles=false;
      if(done.length&&!this.stopped){if(this.c.torrentAutoScan)await onDone();for(const hash of done)this.published.add(hash);}
    }finally{this.finalizingFiles=false;this.polling=false;}
  }
  stop(){this.stopped=true;}
  async list(){this.enabled();const data=await this.rpc('torrent-get',{fields:FIELDS});return {items:(data.torrents||[]).filter(t=>safeHash(t.hashString)).map(t=>({hash:t.hashString,name:t.name,status:t.status,progress:t.percentDone,download:t.rateDownload,upload:t.rateUpload,eta:t.eta,size:t.totalSize,error:t.errorString||this.moveErrors.get(t.hashString)||'',direct:this.directItem(t),destination:this.destination(t),finalizing:t.percentDone===1&&(!!this.stageId(t.downloadDir)||(!!this.c.torrentDirect&&!!this.finalId(t.downloadDir)&&!this.published.has(t.hashString))),location:this.directItem(t)?(this.stageId(t.downloadDir)?'.incomplete (staging)':path.basename(t.downloadDir)):'/downloads',files:(t.files||[]).map((f,index)=>({index,name:f.name,length:f.length,complete:f.bytesCompleted===f.length})).filter(f=>VIDEO.test(f.name)).slice(0,500)})),imports:[...this.jobs.values()],importEnabled:!!this.c.torrentImport,tvImportEnabled:!!this.c.torrentTvImport,animeImportEnabled:!!this.c.torrentAnimeImport,animeDirectEnabled:this.animeDirectEnabled,tvDirectEnabled:this.tvDirectEnabled,directEnabled:!!this.c.torrentDirect,autoScan:!!this.c.torrentAutoScan};}
  async add(b){this.enabled();assert(!this.removing,409,'A removal is in progress');this.adding++;try{assert(b.authorized===true,400,'Confirm you have permission to download and share this content');const magnet=typeof b.magnet==='string'?b.magnet.trim():'';const metainfo=typeof b.metainfo==='string'?b.metainfo:'';assert(!!magnet!==!!metainfo,400,'Supply one magnet or torrent file');if(magnet){let u;try{u=new URL(magnet);}catch{}assert(magnet.length<=16000&&u?.protocol==='magnet:'&&u.searchParams.getAll('xt').some(x=>/^urn:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})$/i.test(x)),400,'A BitTorrent v1 magnet is required');}else{assert(metainfo.length<=1400000&&/^[A-Za-z0-9+/]+={0,2}$/.test(metainfo)&&Buffer.from(metainfo,'base64').length<=1024*1024&&Buffer.from(metainfo,'base64')[0]===100,400,'Invalid torrent file (maximum 1 MB)');}const destination=b.destination===undefined?(this.c.torrentDirect?'movies':'downloads'):b.destination;assert(['movies','tv','anime','downloads'].includes(destination),400,'Choose Movies, TV Series, Anime or download storage');assert(destination!=='movies'||this.c.torrentDirect,409,'Direct movie downloads are disabled');assert(destination!=='tv'||this.tvDirectEnabled,409,'Direct TV downloads are unavailable; check TV_PATH permissions and direct-download settings');assert(destination!=='anime'||this.animeDirectEnabled,409,'Direct Anime downloads unavailable; check ANIME_PATH permissions');const directory=destination==='anime'?path.join(this.animeRoot,'.incomplete',randomUUID()):destination==='movies'?path.join(this.stageRoot,randomUUID()):destination==='tv'?path.join(this.tvRoot,'.incomplete',randomUUID()):this.c.torrentRemote;const result=await this.rpc('torrent-add',{...(magnet?{filename:magnet}:{metainfo}), 'download-dir':directory,paused:false});return {duplicate:!!result['torrent-duplicate']};}finally{this.adding--;}}
  // Ask Transmission to remove only its tracked files, never recursively delete a library folder.
  deletionPaths(t){
    const remote=t.downloadDir, direct=this.directItem(t);
    assert(typeof remote==='string'&&path.posix.normalize(remote)===remote,409,'Unsafe download location');
    const volume=this.c.torrentRemote;
    assert(direct||remote===volume||inside(volume,remote),409,'Download is outside managed storage; remove task only');
    assert(!direct||(this.rootFor(remote)===this.animeRoot?this.c.torrentAnimeImport===this.animeRoot:this.rootFor(remote)===this.tvRoot?this.c.torrentTvImport===this.tvRoot:this.c.torrentImport===this.directRoot),409,'Library storage is not writable; remove task only');
    const root=direct?this.rootFor(remote):this.c.torrentLocal;
    const base=direct?remote:path.resolve(root,path.posix.relative(volume,remote));
    assert(Array.isArray(t.files),409,'Download file list unavailable; try again');
    return {root,base,paths:t.files.map(f=>{assert(typeof f.name==='string'&&!path.posix.isAbsolute(f.name)&&!f.name.includes('\\')&&!f.name.split('/').some(x=>!x||x==='.'||x==='..'),409,'Unsafe download filename; remove task only');const full=path.resolve(base,f.name);assert(inside(base,full)&&inside(root,full),409,'Unsafe download path');return full;})};
  }
  // Called while library deletion holds the same maintenance lock used by torrent removal.
  async libraryMatches(files){
    if(!this.c.torrents)return [];
    const {torrents=[]}=await this.rpc('torrent-get',{fields:FIELDS});
    const targets=new Set(files.map(f=>f.target)),inodes=new Set(files.map(f=>f.inode)),directories=files.filter(f=>f.dir).map(f=>f.target),matches=[];
    for(const t of torrents){
      assert(safeHash(t.hashString),409,'Unverifiable torrent task');
      const remote=t.downloadDir;
      assert(typeof remote==='string'&&path.posix.isAbsolute(remote)&&path.posix.normalize(remote)===remote,409,'Unverifiable torrent location');
      const root=[this.directRoot,this.tvRoot,this.animeRoot].find(r=>remote===r||inside(r,remote));
      const volume=this.c.torrentRemote;
      assert(root||remote===volume||inside(volume,remote),409,'Torrent outside managed storage; check download queue');
      const base=root?remote:path.resolve(this.c.torrentLocal,path.posix.relative(volume,remote));
      if(!Array.isArray(t.files)||!t.files.length){assert(!root||!files.some(f=>inside(base,f.target)||base===f.target||f.dir&&inside(f.target,base)),409,'Torrent metadata unavailable; check download queue');continue;}
      let hit=false;
      for(const f of t.files){assert(typeof f.name==='string'&&!path.posix.isAbsolute(f.name)&&!f.name.includes('\\')&&!f.name.split('/').some(x=>!x||x==='.'||x==='..'),409,'Unsafe torrent filename');const p=path.resolve(base,f.name);assert(inside(base,p),409,'Unsafe torrent path');if(targets.has(p)||directories.some(d=>inside(d,p))){hit=true;break;}try{const st=await fs.stat(p,{bigint:true});if(inodes.has(`${st.dev}:${st.ino}`)){hit=true;break;}}catch(e){if(e.code!=='ENOENT'&&e.code!=='ENOTDIR')throw new HttpError(409,'Cannot verify torrent ownership');}}
      if(hit)matches.push({hash:t.hashString,name:String(t.name||'Torrent').slice(0,200),files:t.files.length});
    }return matches.sort((a,b)=>a.hash.localeCompare(b.hash));
  }
  async checkDeletion(t,others){
    const {root,base,paths}=this.deletionPaths(t);
    // Reject symlinks, directory-as-file collisions, and overlapping torrent files.
    assert(await fs.realpath(root).catch(()=>null)===root,409,'Download storage unavailable or unsafe');
    async function check(full,file){let current=root;const parts=path.relative(root,full).split(path.sep).filter(Boolean);for(const [i,part] of parts.entries()){current=path.join(current,part);let st;try{st=await fs.lstat(current);}catch(e){if(e.code==='ENOENT')return;throw new HttpError(409,'Cannot verify download files; check storage permissions');}assert(!st.isSymbolicLink()&&(file&&i===parts.length-1?st.isFile():st.isDirectory()),409,'Unsafe download path; remove task only');}}
    await check(base,false);
    const candidates=new Set(paths.flatMap(p=>[p,p+'.part']));
    for(const p of candidates)await check(p,true);
    for(const other of others){if(other.hashString?.toLowerCase()===t.hashString?.toLowerCase())continue;let otherPaths;try{otherPaths=this.deletionPaths(other);}catch{ // Unrecognized location may still overlap: refuse rather than guess.
      throw new HttpError(409,'Another download has an unverifiable location; remove task only');
    }
      assert(![...candidates].some(p=>otherPaths.paths.some(q=>[q,q+'.part'].some(v=>p===v||inside(p,v)||inside(v,p)))),409,'Files overlap another torrent; remove task only');
    }
    return {base,paths:[...candidates]};
  }
  async control(hash,action,b={}){
    assert(safeHash(hash),400,'Invalid torrent ID');const methods={pause:'torrent-stop',resume:'torrent-start',remove:'torrent-remove'};assert(Object.hasOwn(methods,action),400,'Invalid action');assert(b&&typeof b==='object'&&!Array.isArray(b)&&(b.deleteFiles===undefined||typeof b.deleteFiles==='boolean'),400,'Invalid delete choice');
    assert(!this.removing,409,'A removal is in progress');assert(![...this.jobs.values()].some(j=>j.hash.toLowerCase()===hash.toLowerCase()&&j.status==='copying'),409,'Import in progress');
    if(action!=='remove'){await this.rpc(methods[action],{ids:[hash]});return {ok:true};}
    const deleteFiles=b.deleteFiles===true;assert(!this.finalizingFiles&&!this.adding,409,'Download maintenance in progress; try again');this.removing=true;
    try{
      let library=false,checked=null;
      if(deleteFiles){const {torrents=[]}=await this.rpc('torrent-get',{fields:FIELDS});const t=torrents.find(x=>x.hashString?.toLowerCase()===hash.toLowerCase());assert(t,404,'Download task no longer exists');checked=await this.checkDeletion(t,torrents);library=this.directItem(t)&&!!this.finalId(t.downloadDir);}
      await this.rpc('torrent-remove',{ids:[hash],'delete-local-data':deleteFiles});
      let warning='';if(checked){let remaining=0;for(const p of checked.paths){try{await fs.lstat(p);remaining++;}catch(e){if(e.code!=='ENOENT')remaining++;}}if(remaining)warning='Task removed, but some tracked file paths remain or cannot be verified. Check download storage permissions.';else if(!checked.paths.length)warning='Task removed. No file list was available, so untracked leftovers cannot be verified.';}
      return {ok:true,deleteFiles,library,warning};
    }finally{this.removing=false;}
  }
  async import(hash,b,onDone=()=>{}){this.enabled();assert(!this.removing,409,'A removal is in progress');const destination=b.destination===undefined?'movies':b.destination;assert(['movies','tv','anime'].includes(destination),400,'Choose Movies, TV Series or Anime');const importRoot=destination==='anime'?this.c.torrentAnimeImport:destination==='tv'?this.c.torrentTvImport:this.c.torrentImport;assert(importRoot,403,'Selected library import is not enabled');assert(safeHash(hash)&&Number.isSafeInteger(b.index)&&b.index>=0,400,'Invalid file selection');assert(typeof b.title==='string'&&b.title.length<=150&&b.title.trim()===b.title&&b.title!=='.'&&b.title!=='..'&&!/[\\/\x00-\x1f\x7f]/.test(b.title)&&!b.title.startsWith('.')&&b.title.length>0,400,'Enter a valid media folder name');assert(![...this.jobs.values()].some(j=>j.status==='copying'),409,'Another import is in progress');const r=await this.rpc('torrent-get',{ids:[hash],fields:FIELDS});const t=r.torrents?.[0],f=t?.files?.[b.index];assert(t?.hashString?.toLowerCase()===hash.toLowerCase()&&f&&f.length>0&&f.bytesCompleted===f.length&&VIDEO.test(f.name),409,'Selected video is not complete');const remote=path.posix.normalize(t.downloadDir||'');assert(remote===this.c.torrentRemote||inside(this.c.torrentRemote,remote),403,'Download is outside the configured staging root');assert(typeof f.name==='string'&&!path.posix.isAbsolute(f.name)&&!f.name.split('/').some(x=>!x||x==='.'||x==='..')&&!f.name.includes('\\'),400,'Unsafe download filename');const root=await fs.realpath(this.c.torrentLocal),source=path.resolve(root,path.posix.relative(this.c.torrentRemote,remote),f.name);assert(inside(root,source)&&await fs.realpath(source)===source,403,'Unsafe download path');const st=await fs.stat(source);assert(st.isFile()&&st.size===f.length,409,'Downloaded file size differs');const targetRoot=await fs.realpath(importRoot);const dest=path.join(targetRoot,b.title);assert(inside(targetRoot,dest),400,'Invalid target');assert(![...this.jobs.values()].some(j=>j.status==='copying'),409,'Another import is in progress');assert(!this.removing,409,'A removal is in progress');const job={id:randomUUID(),hash,title:b.title,destination,status:'copying',created:Date.now()};this.jobs.set(job.id,job);while(this.jobs.size>30)this.jobs.delete(this.jobs.keys().next().value);void this.copy(job,source,dest,path.basename(f.name),onDone);return job;}
  async copy(job,source,dest,name,onDone){let created=false;const temp=path.join(dest,'.glc-import.part');try{await fs.mkdir(dest);created=true;await fs.copyFile(source,temp,fs.constants.COPYFILE_EXCL);if((await fs.stat(temp)).size!==(await fs.stat(source)).size)throw Error('Copy size mismatch');await fs.rename(temp,path.join(dest,name));job.status='completed';try{await onDone();}catch{job.warning='Imported; run a library scan manually';}}catch(e){if(created){await fs.rm(temp,{force:true}).catch(()=>{});await fs.rmdir(dest).catch(()=>{});}job.status='failed';job.error=e.code==='EEXIST'?'Media folder already exists':e.code==='ENOSPC'?'Not enough disk space':'Import failed; check storage permissions';}}
}
