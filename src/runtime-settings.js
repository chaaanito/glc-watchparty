import {assert} from './security.js';
import net from 'node:net';
// Explicit allowlist: never permit arbitrary environment variables, paths, or proxy policy changes.
const num=(key,property,label,group,min,max,scale=1,help='')=>({key,property,label,group,type:'number',min,max,scale,help});
const flag=(key,property,label,group,help='')=>({key,property,label,group,type:'boolean',help});
const string=(key,property,label,group,max,help='',secret=false)=>({key,property,label,group,type:'text',max,help,secret});
export const fields=[
 string('TMDB_API_KEY','tmdb','TMDB API key','Metadata',512,'Leave blank to keep the current key. Reset to use .env; clear to disable.',true),
 string('TMDB_LANGUAGE','language','Metadata language','Metadata',35,'Example: en-US'),
 string('SERVER_NAME','name','Server name','General',100),
 num('HLS_SEGMENT_DURATION','segment','Target segment duration (seconds)','Streaming',1,30,1,'New packages only; actual boundaries depend on keyframes.'),
 num('HLS_CACHE_MAX_GB','cacheBytes','Cache limit (GB)','Streaming',1,100000,1e9,'Pinned packages remain protected. Lower limits may prevent new or in-progress packages from completing.'),
 num('HLS_MIN_FREE_MB','minFreeBytes','Minimum free space (MiB)','Streaming',0,100000,1024**2),
 num('STREAM_POOL_MAX_WORKERS','workers','Normal packaging workers','Streaming',1,16,1,'One extra priority seek slot; running jobs are not cancelled.'),
 num('STREAM_POOL_MAX_QUEUE','queue','Maximum waiting jobs','Streaming',1,10000),
 num('STREAM_TOKEN_TTL_SEC','tokenTTL','Playback token lifetime (seconds)','Streaming',60,86400,1000,'New playback tokens only.'),
 num('HLS_JOB_TIMEOUT_SEC','jobTimeout','Packaging timeout (seconds)','Streaming',10,86400,1000),
 num('MEDIA_PROBE_TIMEOUT_SEC','probeTimeout','Media inspection timeout (seconds)','Streaming',10,1800,1000),
 flag('TIMELINE_THUMBNAILS','thumbnails','Timeline thumbnails','Streaming','New or refreshed players read this setting.'),
 num('SCAN_INTERVAL_MINUTES','scanMinutes','Automatic scan interval (minutes)','Library',0,10080,1,'0 disables periodic scans.'),
 flag('HLS_PREPACKAGE','prepackage','Prepare HLS during scans','Library','Can consume significant storage and disk bandwidth.'),
 num('TORRENT_DOWNLOAD_LIMIT_KBPS','torrentDownloadLimit','Download speed limit (kB/s)','Downloads',0,10000000,1,'0 = unlimited. Applied to Transmission; check daemon status below.'),
 num('TORRENT_UPLOAD_LIMIT_KBPS','torrentUploadLimit','Upload speed limit (kB/s)','Downloads',0,10000000,1,'0 = unlimited. Applied to Transmission; check daemon status below.'),
 flag('TORRENT_AUTO_SCAN','torrentAutoScan','Scan after direct torrent completion','Library'),
 {key:'REGISTRATION_MODE',property:'registration',label:'Registration policy',group:'Accounts',type:'select',options:['approval','open','closed']},
 num('SESSION_HOURS','sessionHours','Account session lifetime (hours)','Accounts',1,720,1,'Default 24 hours from sign-in. Applies to new account sessions only; closing the browser does not revoke a remembered session.'),
 {key:'LIVE_ALLOWED_HOSTS',property:'liveHosts',label:'Allowed public IPTV hosts',group:'IPTV',type:'text',max:4096,hostList:true,help:'Comma-separated hostnames or IPv4 addresses only. Private addresses still require an explicit .env allowlist.'},
 flag('LIVE_TRANSCODING_ENABLED','liveTranscoding','Enable live TV 360p / 480p transcoding','IPTV','Off by default. Select 360p or 480p per channel in Administration. One shared low-priority encoder; two-second HLS segments. Disabling stops live encoders.'),
 num('LIVE_CACHE_MAX_MB','liveBytes','Live cache (MiB)','IPTV',1,4096,1024**2),
 num('LIVE_MAX_OBJECT_MB','liveObject','Maximum upstream object (MiB)','IPTV',1,128,1024**2),
 num('LIVE_REQUEST_TIMEOUT_SEC','liveTimeout','Upstream timeout per attempt (seconds)','IPTV',3,60,1000,'Includes DNS, redirects and response download.'),
 num('LIVE_REQUEST_RETRIES','liveRetries','Temporary failure retries','IPTV',0,2,1,'Retries timeouts and selected temporary HTTP/network failures, not authorization errors.'),
 num('LIVE_MAX_REDIRECTS','liveRedirects','Maximum validated redirects','IPTV',0,5,1,'Every destination must be allowed; HTTPS downgrade is blocked.'),
 num('LIVE_MAX_CONCURRENT','liveConcurrent','Concurrent upstream requests','IPTV',1,100),
 num('ROOM_MAX_PARTICIPANTS','roomSize','Maximum participants per room','Watch parties',2,100),
 num('ROOM_MAX_ACTIVE','roomCount','Maximum active rooms','Watch parties',1,1000),
 num('BACKUP_INTERVAL_HOURS','backupHours','Backup interval (hours)','Maintenance',0,720,1,'0 disables automatic backups.'),
 num('BACKUP_RETAIN','backupRetain','Backups retained','Maintenance',1,90,1,'Applied on the next backup.'),
 num('AUDIT_RETENTION_DAYS','auditDays','Audit retention (days)','Maintenance',1,365),
];
fields.push(
 {key:'SAVER_FORMAT',property:'saverFormat',label:'Encoded segment format',group:'Streaming engine',type:'select',options:['ts','fmp4'],help:'MPEG-TS is the compatibility default. Fragmented MP4 uses on-demand initialization and media objects for VOD and rolling fMP4 for live encoding. New packages only.'},
 {key:'PLAYER_ENGINE',property:'playerEngine',label:'Web playback engine',group:'Streaming engine',type:'select',options:['legacy','shaka'],help:'Shaka is an opt-in unified HLS/DASH engine. Legacy is the compatibility default. Applies to new playback.'},
 {key:'MEDIA_TRANSPORT',property:'mediaTransport',label:'Application transport',group:'Streaming engine',type:'select',options:['https','websocket'],help:'WebSocket mode uses binary media and JSON API requests. Requires Shaka-compatible browser; no automatic HTTP media fallback. Initial app and server discovery still use HTTP. Reconnect to apply.'},
 flag('TRANSCODING_ENABLED','transcoding','Enable 360p / 480p video/audio fallback','Network efficiency','Off by default. One low-priority encoder, one thread, only requested six-second segments. Live TV uses a separate IPTV setting.'),
 flag('STREAM_ADAPTIVE_BUFFER','adaptiveBuffer','Adaptive buffering','Network efficiency'),
 flag('STREAM_BANDWIDTH_DETECTION','bandwidthDetection','Bandwidth detection','Network efficiency'),
 flag('STREAM_SMART_PREFETCH','smartPrefetch','Forward segment prefetch','Network efficiency','Uses the HLS player buffer, not duplicate downloads.'),
 num('STREAM_BUFFER_MIN_SEC','bufferMin','Minimum target buffer (seconds)','Network efficiency',5,120),
 num('STREAM_BUFFER_MAX_SEC','bufferMax','Maximum target buffer (seconds)','Network efficiency',15,300),
 num('STREAM_MAX_BUFFER_MB','bufferMB','Target buffer memory (MiB)','Network efficiency',16,256),
 num('STREAM_BACK_BUFFER_SEC','backBuffer','Retain behind playhead (seconds)','Network efficiency',0,120),
 flag('HTTP_COMPRESSION','httpCompression','Compress text responses','Network efficiency'),
 flag('STREAM_AUTO_QUALITY','autoQuality','Choose existing lower-bitrate movie versions','Network efficiency','Solo playback only, verified similar runtimes; no encoding.'),
 flag('LAZY_LOAD_ARTWORK','lazyArtwork','Lazy-load poster images','Network efficiency'),
 flag('NETWORK_AWARE_ARTWORK','networkArtwork','Smaller artwork on slow connections','Network efficiency'),
 num('STREAM_IDLE_TIMEOUT_SEC','idleTimeout','Idle playback timeout (seconds; 0 disables)','Network efficiency',0,3600),
 num('STREAM_HEARTBEAT_INTERVAL_SEC','heartbeat','Playback heartbeat (seconds)','Network efficiency',10,120),
 {key:'ROOM_BUFFER_SYNC',property:'roomBufferSync',label:'Room buffering policy',group:'Watch parties',type:'select',options:['host','independent']},
 num('ROOM_BUFFER_GRACE_MS','roomBufferGrace','Host buffering grace (ms)','Watch parties',0,10000),
 num('ROOM_RESUME_COUNTDOWN_SEC','roomResumeCountdown','Resume countdown (seconds)','Watch parties',0,10)
);
const byKey=new Map(fields.map(f=>[f.key,f]));
function validate(f,v){if(f.hostList){assert(typeof v==='string'&&v.length<=f.max&&!/[\u0000-\u001f\u007f]/.test(v),400,'Invalid '+f.key);const hosts=v.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);assert(hosts.every(h=>net.isIPv4(h)||h.length<=253&&h.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))),400,'Enter comma-separated hostnames or IPv4 addresses without ports, schemes or paths');return [...new Set(hosts)].join(',');}let ok=false;if(f.type==='number')ok=Number.isSafeInteger(v)&&v>=f.min&&v<=f.max;else if(f.type==='boolean')ok=typeof v==='boolean';else if(f.type==='select')ok=f.options.includes(v);else if(typeof v==='string'&&v.length<=f.max&&!/[\u0000-\u001f\u007f]/.test(v)){ok=f.secret?(!v||/^[A-Za-z0-9._~-]+$/.test(v)):f.key==='TMDB_LANGUAGE'?/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(v):!!v.trim();}assert(ok,400,`Invalid ${f.key}`);return f.type==='text'?v.trim():v;}
const prefix='runtime:';
export class RuntimeSettings{
 constructor(db,c){this.db=db;this.c=c;this.defaults=new Map(fields.map(f=>[f.key,f.hostList?(c[f.property]||[]).join(','):f.type==='number'?c[f.property]/f.scale:c[f.property]]));this.overrides=new Map();for(const {key,value} of db.prepare("SELECT key,value FROM settings WHERE key LIKE 'runtime:%'").all()){const name=key.slice(prefix.length),f=byKey.get(name);if(!f)continue;try{this.overrides.set(name,validate(f,JSON.parse(value)));}catch{console.warn('Invalid saved runtime setting ignored:',name);}}this.apply();}
 apply(){for(const f of fields){const v=this.overrides.has(f.key)?this.overrides.get(f.key):this.defaults.get(f.key);this.c[f.property]=f.hostList?v.split(',').filter(Boolean):f.type==='number'?v*f.scale:v;}}
 view(){return fields.map(({property,scale,secret,...f})=>({...f,secret:!!secret,source:this.overrides.has(f.key)?'database':'.env / default',...(secret?{configured:!!this.c[property]}:{value:f.hostList?this.c[property].join(','):scale?this.c[property]/scale:this.c[property]})}));}
 update(changes){assert(changes&&typeof changes==='object'&&!Array.isArray(changes),400,'Settings object required');const updates=Object.entries(changes).map(([k,v])=>{const f=byKey.get(k);assert(f,400,'Setting is not runtime editable: '+k);return [k,v===null?null:validate(f,v)];});const candidate=new Map(this.overrides);for(const [k,v] of updates){if(v===null)candidate.delete(k);else candidate.set(k,v);}const effective=k=>candidate.has(k)?candidate.get(k):this.defaults.get(k);assert(effective('MEDIA_TRANSPORT')!=='websocket'||effective('PLAYER_ENGINE')==='shaka'&&this.c.wsAvailable,400,'WebSocket requires the Shaka engine and installed WebSocket dependency');assert(effective('STREAM_BUFFER_MIN_SEC')<=effective('STREAM_BUFFER_MAX_SEC'),400,'Minimum buffer must not exceed maximum');assert(!effective('STREAM_IDLE_TIMEOUT_SEC')||effective('STREAM_IDLE_TIMEOUT_SEC')>=3*effective('STREAM_HEARTBEAT_INTERVAL_SEC'),400,'Idle timeout must be at least three heartbeat intervals');this.db.exec('BEGIN IMMEDIATE');try{for(const [k,v] of updates){if(v===null)this.db.prepare('DELETE FROM settings WHERE key=?').run(prefix+k);else this.db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(prefix+k,JSON.stringify(v));}this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}for(const [k,v] of updates){if(v===null)this.overrides.delete(k);else this.overrides.set(k,v);}this.apply();return updates.map(([k])=>k);}
}
export async function testTMDB(key,fetcher=fetch){assert(key,400,'Configure a TMDB API key first');try{const u=new URL('https://api.themoviedb.org/3/configuration');u.searchParams.set('api_key',key);const r=await fetcher(u,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok){await r.body?.cancel();return {ok:false,message:`TMDB returned HTTP ${r.status}`};}const data=await r.json();return data.images?.secure_base_url?{ok:true,message:'TMDB connection verified'}:{ok:false,message:'Unexpected TMDB response'};}catch{return {ok:false,message:'TMDB could not be reached'};}}

// Desired limits persist in SQLite; daemon is reconciled asynchronously, including after restart.
export class TorrentLimits {
 constructor(c,torrents){this.c=c;this.torrents=torrents;this.applied=null;this.inflight=null;this.failed=false;}
 desired(){return [this.c.torrentDownloadLimit,this.c.torrentUploadLimit];}
 view(){const [down,up]=this.desired();return {state:!this.c.torrents?'disabled':this.inflight?'applying':this.applied?.[0]===down&&this.applied?.[1]===up?'applied':this.failed?'retrying':'pending',download:down,upload:up};}
 sync(){if(!this.c.torrents||this.inflight)return this.inflight;const [down,up]=this.desired();if(this.applied?.[0]===down&&this.applied?.[1]===up)return;const job=Promise.resolve().then(()=>this.torrents.rpc('session-set',{'speed-limit-down-enabled':down>0,'speed-limit-down':down,'speed-limit-up-enabled':up>0,'speed-limit-up':up})).then(()=>{this.applied=[down,up];this.failed=false;},()=>{this.failed=true;}).finally(()=>{this.inflight=null;});this.inflight=job;return job;}
}
