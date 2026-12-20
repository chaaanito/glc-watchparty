import fs from 'node:fs/promises';
import path from 'node:path';
import {digest,fingerprint,cachedProbe,runProcess,safeSource} from './media.js';
import {WorkerPool} from './hls.js';
import {assert} from './security.js';

// Independent, short MPEG-TS or fragmented-MP4 objects. No background full-movie encoding.
// 25 fps gives exactly 150 frames per full 6-second segment.
export const SAVER_SECONDS=6;
export const isSaver=q=>q==='360p'||q==='480p';
export const saverProfile=q=>q==='480p'?{w:854,h:480,video:'700k',max:'900k',audio:'96k',bitrate:950000,maxChunk:2*1024*1024}:{w:640,h:360,video:'350k',max:'450k',audio:'64k',bitrate:500000,maxChunk:1024*1024};
export function saverPlaylist(duration,format='ts'){
  assert(Number.isFinite(duration)&&duration>0&&duration<=86400,422,'360p requires a known movie duration of at most 24 hours');
  const count=Math.ceil(duration/SAVER_SECONDS);
  const lines=['#EXTM3U',format==='fmp4'?'#EXT-X-VERSION:7':'#EXT-X-VERSION:3','#EXT-X-TARGETDURATION:6','#EXT-X-MEDIA-SEQUENCE:0','#EXT-X-PLAYLIST-TYPE:VOD','#EXT-X-INDEPENDENT-SEGMENTS'];
  for(let i=0;i<count;i++){
    if(i)lines.push('#EXT-X-DISCONTINUITY');
    if(format==='fmp4')lines.push(`#EXT-X-MAP:URI="init-${i}.mp4"`);
    lines.push(`#EXTINF:${Math.min(SAVER_SECONDS,duration-i*SAVER_SECONDS).toFixed(6)},`,`chunk-${i}.${format==='fmp4'?'m4s':'ts'}`);
  }
  return lines.concat('#EXT-X-ENDLIST','').join('\n');
}
// Split a self-contained fragmented MP4 into initialization and media objects.
export function splitFragment(bytes){let pos=0,cut=-1,moov=false,mdat=false;while(pos<bytes.length){assert(pos+8<=bytes.length,422,'Invalid fragmented MP4');const size=bytes.readUInt32BE(pos),type=bytes.toString('ascii',pos+4,pos+8);assert(size>=8&&pos+size<=bytes.length,422,'Invalid MP4 box');if(type==='moov')moov=true;if(type==='moof'&&cut<0)cut=pos;if(type==='mdat'&&cut>=0)mdat=true;pos+=size;}assert(moov&&cut>0&&mdat,422,'Fragmented MP4 lacks init or media data');return [bytes.subarray(0,cut),bytes.subarray(cut)];}
export class DataSaver {
  constructor(c,hls){this.c=c;this.hls=hls;this.pool=new WorkerPool(1,8);this.metadataPool=new WorkerPool(1,8);this.waiters=new Map();}
  key(row,track,quality='360p',format='ts'){return digest(JSON.stringify([row.id,row.fingerprint,track,quality+'-'+format+'-v1']));}
  async reserve(n){const h=this.hls;const job=h.publishTail.then(async()=>{await h.evict(n+h.reserved);assert(h.total()+h.reserved+n<=this.c.cacheBytes,507,'HLS cache quota exhausted');const disk=await fs.statfs(h.dir);assert(disk.bavail*disk.bsize-h.reserved>=n+(this.c.minFreeBytes||0),507,'Insufficient free disk space for 360p');h.reserved+=n;});h.publishTail=job.catch(()=>{});await job;}
  async prepare(row,track,quality='360p'){assert(isSaver(quality),400,'Invalid Data Saver quality');assert(this.c.transcoding,403,'Data Saver transcoding is disabled in Server Settings');const format=this.c.saverFormat==='fmp4'?'fmp4':'ts';const key=this.key(row,track,quality,format);const h=this.hls;h.pin(key);try{
    return await this.metadataPool.submit(key,async()=>{
      assert(this.c.transcoding,403,'Data Saver transcoding is disabled in Server Settings');
      const source=await safeSource(row,this.c.roots);assert(await fingerprint(source)===row.fingerprint,409,'Source changed; rescan library');
      const info=await cachedProbe(source,row.fingerprint,Math.min(this.c.probeTimeout,15000));assert(info.video.length,422,'No video stream');
      const audio=track==null?(info.audio.find(a=>a.codec==='aac')||info.audio[0]):info.audio.find(a=>a.index===track);assert(track==null||audio,400,'Unknown audio track');
      let meta=h.entries.get(key);if(!meta){const playlist=saverPlaylist(info.duration,format);const reserve=Buffer.byteLength(playlist)+4096;await this.reserve(reserve);const dest=path.join(h.dir,key);try{await fs.mkdir(dest,{recursive:true});await fs.writeFile(path.join(dest,'index.m3u8'),playlist);meta={mediaId:row.id,mode:quality,format,baseKey:key,offset:0,duration:info.duration,buffered:info.duration,video:'h264',audio:audio?'aac':null,bytes:reserve,last:Date.now()};await fs.writeFile(path.join(dest,'ready.json'),JSON.stringify(meta));h.entries.set(key,meta);}catch(e){await fs.rm(dest,{recursive:true,force:true});throw e;}finally{h.reserved-=reserve;}}
      meta.last=Date.now();return {key,meta};
    });
  }finally{h.unpin(key);}}
  async segment(key,row,track,name,wanted=()=>true){
    assert(this.c.transcoding,403,'Data Saver transcoding is disabled in Server Settings');const h=this.hls,meta=h.entries.get(key);assert(isSaver(meta?.mode)&&key===this.key(row,track,meta.mode,meta.format||'ts'),404,'Data Saver package unavailable');const profile=saverProfile(meta.mode),MAX_CHUNK=profile.maxChunk;
    const fmp4=meta.format==='fmp4';const match=(fmp4?/^(?:chunk-(0|[1-9]\d{0,5})\.m4s|init-(0|[1-9]\d{0,5})\.mp4)$/:/^chunk-(0|[1-9]\d{0,5})\.ts$/).exec(name);assert(match,404,'Invalid Data Saver segment');const index=Number(match[1]??match[2]),start=index*SAVER_SECONDS;assert(start<meta.duration,404,'Segment outside movie');const requested=path.join(h.dir,key,name),dest=path.join(h.dir,key,`chunk-${index}.${fmp4?'m4s':'ts'}`),init=fmp4?path.join(h.dir,key,`init-${index}.mp4`):null;const present=async()=>{try{return (await fs.stat(dest)).size>0&&(!init||(await fs.stat(init)).size>0);}catch{return false;}};meta.last=Date.now();h.pin(key);
    const jobKey=key+':'+index;let waiters=this.waiters.get(jobKey);if(!waiters)this.waiters.set(jobKey,waiters=new Set());const waiter={wanted};waiters.add(waiter);try{if(await present())return requested;await this.pool.submit(jobKey,async()=>{
      assert([...waiters].some(w=>w.wanted()),499,'Segment request was abandoned');
      assert(this.c.transcoding,403,'Data Saver transcoding is disabled in Server Settings');
      if(await present())return;
      const source=await safeSource(row,this.c.roots);assert(await fingerprint(source)===row.fingerprint,409,'Source changed; rescan library');
      const info=await cachedProbe(source,row.fingerprint,Math.min(this.c.probeTimeout,15000));const video=info.video[0];assert(video,422,'No video stream');const audio=track==null?(info.audio.find(a=>a.codec==='aac')||info.audio[0]):info.audio.find(a=>a.index===track);assert(track==null||audio,400,'Unknown audio track');
      const duration=Math.min(SAVER_SECONDS,meta.duration-start),tmp=dest+'.tmp';await this.reserve(MAX_CHUNK);
      try{
        // CPU: one process globally, one decoder/encoder/filter thread, low scheduling priority.
        // Bound each job to a single segment. Fit inside 640x360 (letterbox as needed).
        const args=['-n','-hide_banner','-nostdin','-v','error','-protocol_whitelist','file,pipe','-threads','1','-ss',String(start),'-i',source,'-t',String(duration),'-map',`0:${video.index}`,...(audio?['-map',`0:${audio.index}`]:[]),'-map_metadata','-1','-filter_threads','1','-vf',`scale=w=${profile.w}:h=${profile.h}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${profile.w}:${profile.h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25`,'-c:v','libx264','-preset','ultrafast','-tune','zerolatency','-profile:v','baseline','-pix_fmt','yuv420p','-threads:v','1','-b:v',profile.video,'-maxrate',profile.max,'-bufsize',profile.max,'-g','150','-keyint_min','150','-sc_threshold','0',...(audio?['-c:a','aac','-b:a',profile.audio,'-ac','2','-ar','48000','-threads:a','1']:[]),...(fmp4?['-movflags','+empty_moov+default_base_moof+frag_keyframe+skip_trailer','-f','mp4']:['-muxdelay','0','-muxpreload','0','-f','mpegts']),tmp];
        await fs.rm(tmp,{force:true});await runProcess('nice',['-n','15','ffmpeg',...args],{timeout:Math.min(this.c.jobTimeout,25000)});
        const size=(await fs.stat(tmp)).size;assert(size>0&&size<=MAX_CHUNK,422,'Data Saver segment exceeded size limit');assert(await fingerprint(source)===row.fingerprint,409,'Source changed during encoding');if(init){const [head,fragment]=splitFragment(await fs.readFile(tmp));const previous=(await fs.stat(init).catch(()=>null))?.size||0;const previousMedia=(await fs.stat(dest).catch(()=>null))?.size||0;await fs.writeFile(init+'.tmp',head);await fs.writeFile(dest+'.media.tmp',fragment);await fs.rename(init+'.tmp',init);await fs.rename(dest+'.media.tmp',dest);meta.bytes+=size-previous-previousMedia;}else{await fs.rename(tmp,dest);meta.bytes+=size;}meta.last=Date.now();await fs.writeFile(path.join(h.dir,key,'ready.json'),JSON.stringify(meta));return dest;
      }finally{h.reserved-=MAX_CHUNK;await fs.rm(tmp,{force:true});if(init){await fs.rm(init+'.tmp',{force:true});await fs.rm(dest+'.media.tmp',{force:true});}}
    });return requested;}finally{waiters.delete(waiter);if(!waiters.size)this.waiters.delete(jobKey);h.unpin(key);}
  }
  response(meta){return {...meta,complete:true,bitrate:saverProfile(meta.mode).bitrate};}
}
