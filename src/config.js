import path from 'node:path';
const e=process.env;
function integer(k,d,min,max){const v=e[k]===undefined?d:Number(e[k]);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(`Invalid ${k}`);return v;}
function bool(k,d=false){if(e[k]===undefined)return d;if(!['true','false'].includes(e[k]))throw Error(`Invalid ${k}`);return e[k]==='true';}
const list=k=>(e[k]||'').split(',').map(s=>s.trim()).filter(Boolean);
export const config={name:e.SERVER_NAME||'Watch Party Media Server',host:e.HOST||'0.0.0.0',port:integer('PORT',3000,1,65535),publicUrl:e.PUBLIC_SERVER_URL||'',data:path.resolve(e.DATA_DIR||'data'),cache:path.resolve(e.CACHE_DIR||'cache'),roots:[{kind:'movie',path:path.resolve(e.MEDIA_MOVIES_PATH||'media/movies')},{kind:'episode',path:path.resolve(e.MEDIA_TV_PATH||'media/tv')},...(e.MEDIA_ANIME_PATH?[{kind:'anime',path:path.resolve(e.MEDIA_ANIME_PATH)}]:[])],admin:e.BOOTSTRAP_ADMIN_USER||'admin',adminPassword:e.BOOTSTRAP_ADMIN_PASSWORD||'',registration:e.REGISTRATION_MODE||'approval',sessionHours:integer('SESSION_HOURS',24,1,720),cors:list('CORS_ALLOWED_ORIGINS'),insecure:bool('ALLOW_INSECURE_LAN'),trustProxy:bool('TRUST_PROXY'),segment:integer('HLS_SEGMENT_DURATION',4,1,30),cacheBytes:integer('HLS_CACHE_MAX_GB',100,1,100000)*1e9,workers:integer('STREAM_POOL_MAX_WORKERS',2,1,16),queue:integer('STREAM_POOL_MAX_QUEUE',100,1,10000),tokenTTL:integer('STREAM_TOKEN_TTL_SEC',14400,60,86400)*1000,jobTimeout:integer('HLS_JOB_TIMEOUT_SEC',1800,10,86400)*1000,scanMinutes:integer('SCAN_INTERVAL_MINUTES',60,0,10080),prepackage:bool('HLS_PREPACKAGE'),tmdb:e.TMDB_API_KEY||'',language:e.TMDB_LANGUAGE||'en-US',liveHosts:list('LIVE_ALLOWED_HOSTS').map(x=>x.toLowerCase()),privateHosts:list('LIVE_ALLOW_PRIVATE_HOSTS').map(x=>x.toLowerCase()),liveBytes:integer('LIVE_CACHE_MAX_MB',128,1,4096)*1024**2,liveObject:integer('LIVE_MAX_OBJECT_MB',32,1,128)*1024**2,liveTimeout:integer('LIVE_REQUEST_TIMEOUT_SEC',15,3,60)*1000,liveRetries:integer('LIVE_REQUEST_RETRIES',1,0,2),liveRedirects:integer('LIVE_MAX_REDIRECTS',5,0,5),liveConcurrent:integer('LIVE_MAX_CONCURRENT',12,1,100),roomSize:integer('ROOM_MAX_PARTICIPANTS',20,2,100),roomCount:integer('ROOM_MAX_ACTIVE',50,1,1000),castId:e.CAST_RECEIVER_APP_ID||'CC1AD845'};
if(!['approval','closed','open'].includes(config.registration))throw Error('Invalid REGISTRATION_MODE');
if(config.publicUrl){const u=new URL(config.publicUrl);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('PUBLIC_SERVER_URL must be an origin');}

Object.assign(config,{probeTimeout:integer('MEDIA_PROBE_TIMEOUT_SEC',300,10,1800)*1000,thumbnails:bool('TIMELINE_THUMBNAILS'),backupHours:integer('BACKUP_INTERVAL_HOURS',24,0,720),backupRetain:integer('BACKUP_RETAIN',7,1,90),auditDays:integer('AUDIT_RETENTION_DAYS',30,1,365),minFreeBytes:integer('HLS_MIN_FREE_MB',512,0,100000)*1024**2});
Object.assign(config,{torrents:bool('TORRENTS_ENABLED'),torrentRpc:e.TORRENT_RPC_URL||'http://127.0.0.1:9091/transmission/rpc',torrentUser:e.TORRENT_RPC_USER||'',torrentPassword:e.TORRENT_RPC_PASSWORD||'',torrentRemote:path.posix.resolve(e.TORRENT_REMOTE_DIR||'/downloads'),torrentLocal:path.resolve(e.TORRENT_LOCAL_DIR||'/downloads'),torrentImport:e.TORRENT_IMPORT_DIR?path.resolve(e.TORRENT_IMPORT_DIR):'',torrentTvImport:e.TORRENT_TV_IMPORT_DIR?path.resolve(e.TORRENT_TV_IMPORT_DIR):''});
if(config.torrents){const u=new URL(config.torrentRpc);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!config.torrentUser||config.torrentPassword.length<12||config.torrentRemote==='/')throw Error('Configure a valid TORRENT_RPC_URL, TORRENT_RPC_USER and TORRENT_RPC_PASSWORD (12+ characters)');}


Object.assign(config,{torrentDirect:bool('TORRENT_DOWNLOAD_DIRECT'),torrentAutoScan:bool('TORRENT_AUTO_SCAN',true),torrentDirectRoot:path.resolve(e.TORRENT_DIRECT_ROOT||'/app/movie-import'),torrentTvDirectRoot:path.resolve(e.TORRENT_TV_DIRECT_ROOT||'/app/tv-import'),torrentTvDirectReady:bool('TORRENT_TV_DIRECT_READY')});
if(config.torrents&&config.torrentDirect&&config.torrentImport!==config.torrentDirectRoot)throw Error('Direct downloads require the writable movie import mount');
Object.assign(config,{torrentDownloadLimit:integer('TORRENT_DOWNLOAD_LIMIT_KBPS',0,0,10000000),torrentUploadLimit:integer('TORRENT_UPLOAD_LIMIT_KBPS',0,0,10000000)});

Object.assign(config,{adaptiveBuffer:bool('STREAM_ADAPTIVE_BUFFER',true),bandwidthDetection:bool('STREAM_BANDWIDTH_DETECTION',true),smartPrefetch:bool('STREAM_SMART_PREFETCH',true),bufferMin:integer('STREAM_BUFFER_MIN_SEC',15,5,120),bufferMax:integer('STREAM_BUFFER_MAX_SEC',120,15,300),bufferMB:integer('STREAM_MAX_BUFFER_MB',64,16,256),backBuffer:integer('STREAM_BACK_BUFFER_SEC',30,0,120),httpCompression:bool('HTTP_COMPRESSION',true),autoQuality:bool('STREAM_AUTO_QUALITY',true),lazyArtwork:bool('LAZY_LOAD_ARTWORK',true),networkArtwork:bool('NETWORK_AWARE_ARTWORK',true),idleTimeout:integer('STREAM_IDLE_TIMEOUT_SEC',300,0,3600),heartbeat:integer('STREAM_HEARTBEAT_INTERVAL_SEC',30,10,120),roomBufferSync:e.ROOM_BUFFER_SYNC||'host',roomBufferGrace:integer('ROOM_BUFFER_GRACE_MS',1500,0,10000),roomResumeCountdown:integer('ROOM_RESUME_COUNTDOWN_SEC',3,0,10)});
if(!['host','independent'].includes(config.roomBufferSync)||config.bufferMin>config.bufferMax||config.idleTimeout&&config.idleTimeout<config.heartbeat*3)throw Error('Invalid network settings: buffer bounds, heartbeat or room sync');

// Transcoding is disabled by default; only the administrator runtime setting can enable it.
config.transcoding=false;

// Live transcoding is independently enabled through administrator settings only.
config.liveTranscoding=false;

// Internal writable aliases supplied by the supervisor independently of Transmission.
config.mediaDeleteMovies=e.MEDIA_DELETE_MOVIES_DIR?path.resolve(e.MEDIA_DELETE_MOVIES_DIR):'';
config.mediaDeleteTv=e.MEDIA_DELETE_TV_DIR?path.resolve(e.MEDIA_DELETE_TV_DIR):'';

Object.assign(config,{mediaDeleteAnime:e.MEDIA_DELETE_ANIME_DIR?path.resolve(e.MEDIA_DELETE_ANIME_DIR):'',torrentAnimeImport:e.TORRENT_ANIME_IMPORT_DIR?path.resolve(e.TORRENT_ANIME_IMPORT_DIR):'',torrentAnimeDirectRoot:path.resolve(e.TORRENT_ANIME_DIRECT_ROOT||'/app/anime-import'),torrentAnimeDirectReady:bool('TORRENT_ANIME_DIRECT_READY')});

// New transport is opt-in until verified on the deployed devices.
config.playerEngine='legacy';
config.mediaTransport='https';
config.saverFormat='ts';
