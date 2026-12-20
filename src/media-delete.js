import fs from 'node:fs';
import path from 'node:path';
import {assert,HttpError} from './security.js';
const inside=(root,p)=>p.startsWith(root+path.sep);
const stamp=s=>`${s.dev}:${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`;
const stat=p=>fs.lstatSync(p,{bigint:true});
// Only indexed regular files may be deleted. Validate both views of the same inode.
export function deletionFile(c,row){
 const root=c.roots.find(r=>r.kind===(row.kind==='extra'?'movie':row.kind));
 const alias=row.kind==='anime'?c.mediaDeleteAnime:row.kind==='episode'?c.mediaDeleteTv:c.mediaDeleteMovies;
 assert(root&&alias&&inside(root.path,row.path),409,'Library is read-only; configure writable storage (TORRENT_IMPORT_MODE=rw)');
 const rel=path.relative(root.path,row.path),target=path.join(alias,rel);
 try{
  assert(inside(alias,target)&&fs.realpathSync(root.path)===root.path&&fs.realpathSync(alias)===alias,409,'Unsafe library root');
  const sourceRoot=stat(root.path),aliasRoot=stat(alias);
  assert(sourceRoot.isDirectory()&&aliasRoot.isDirectory()&&sourceRoot.dev===aliasRoot.dev&&sourceRoot.ino===aliasRoot.ino,409,'Writable mount does not match library root');
  assert(fs.realpathSync(row.path)===row.path&&fs.realpathSync(target)===target,409,'Symlink or changed media path; deletion refused');
  const source=stat(row.path),dest=stat(target);
  assert(source.isFile()&&dest.isFile()&&stamp(source)===stamp(dest)&&stamp(source)===row.fingerprint,409,'Media changed or writable mount does not match; rescan first');
  fs.accessSync(path.dirname(target),fs.constants.W_OK|fs.constants.X_OK);
  return {target,size:Number(source.size),inode:`${source.dev}:${source.ino}`,links:Number(source.nlink)};
 }catch(e){if(e.status)throw e;throw new HttpError(409,'Media file unavailable or storage not writable; check mounts and rescan');}
}
export function deleteIndexedFile(c,row){
 const f=deletionFile(c,row);
 // Pin the validated parent directory on Linux so replacing an ancestor cannot redirect unlink.
 const parent=path.dirname(f.target),fd=fs.openSync(parent,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
 try{
  const anchored=`/proc/self/fd/${fd}/${path.basename(f.target)}`;
  assert(fs.realpathSync(`/proc/self/fd/${fd}`)===parent&&stamp(stat(anchored))===row.fingerprint,409,'Media changed; deletion refused');
  fs.unlinkSync(anchored);
  return f;
 }finally{fs.closeSync(fd);}
}
export function selectDeletionRows(db,b){
 assert(b&&typeof b==='object'&&!Array.isArray(b)&&['files','season','series'].includes(b.scope),400,'Invalid deletion scope');
 const lookup=db.prepare('SELECT * FROM media WHERE id=? AND (available=1 OR EXISTS(SELECT 1 FROM media_exclusions WHERE media_id=media.id))');
 const get=id=>{assert(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id),400,'Invalid media ID');const r=lookup.get(id);assert(r,404,'Media entry missing');return r;};
 let rows;
 if(b.scope==='files'){assert(Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length<=1000,400,'Select 1–1000 media files');rows=[...new Set(b.ids)].map(get);}
 else{const r=get(b.id);assert(['episode','anime'].includes(r.kind)&&r.series&&(b.scope!=='season'||r.season!=null),400,'Select an identified TV episode');const query="SELECT * FROM media WHERE kind=? AND series=? AND (available=1 OR EXISTS(SELECT 1 FROM media_exclusions WHERE media_id=media.id))";rows=b.scope==='season'?db.prepare(query+' AND season=? ORDER BY path LIMIT 1001').all(r.kind,r.series,r.season):db.prepare(query+' ORDER BY path LIMIT 1001').all(r.kind,r.series);}
 assert(rows.length&&rows.length<=1000,400,'Select at most 1000 indexed files per operation');return rows.sort((a,b)=>a.id.localeCompare(b.id));
}
// Older packages do not carry an owner. Identify base keys with the original
// fingerprint and common audio indices across every historically valid segment duration.
export function relatedCacheKeys(hls,saver,rows){
 const ids=new Set(rows.map(r=>r.id)),legacy=new Set([...hls.entries].filter(([,v])=>!v.mediaId).map(([k,v])=>v.baseKey||k)),bases=new Set();
 if(legacy.size)for(const row of rows){for(const track of [null,...Array.from({length:64},(_,i)=>i)]){const saverKey=saver.key(row,track);if(legacy.delete(saverKey))bases.add(saverKey);for(let segment=1;segment<=30;segment++){const k=hls.key(row,track,0,segment);if(legacy.delete(k))bases.add(k);}if(!legacy.size)break;}if(!legacy.size)break;}
 return [...hls.entries].filter(([k,v])=>ids.has(v.mediaId)||bases.has(k)||bases.has(v.baseKey)).map(([k])=>k);
}
