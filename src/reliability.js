import {backup} from 'node:sqlite';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {hash,assert} from './security.js';
export function migrate(db){const v=db.prepare('PRAGMA user_version').get().user_version;if(v>2)throw Error('Database newer than application');if(v===2)return;db.exec(`BEGIN;
CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS profile_progress(profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,media_id TEXT REFERENCES media(id),position REAL NOT NULL,duration REAL NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(profile_id,media_id));
CREATE TABLE IF NOT EXISTS profile_favorites(profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,media_id TEXT REFERENCES media(id),PRIMARY KEY(profile_id,media_id));
CREATE TABLE IF NOT EXISTS session_devices(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,device_id TEXT UNIQUE NOT NULL,label TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT,action TEXT NOT NULL,status INTEGER NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS two_factor(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,secret TEXT NOT NULL,last_step INTEGER NOT NULL DEFAULT -1);
CREATE TABLE IF NOT EXISTS recovery_codes(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,digest TEXT NOT NULL,PRIMARY KEY(user_id,digest));
CREATE TABLE IF NOT EXISTS local_metadata(media_id TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS progress_updated ON progress(user_id,updated);
CREATE INDEX IF NOT EXISTS audit_created ON audit_log(created);
PRAGMA user_version=2; COMMIT;`);}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf){let bits=0,value=0,out='';for(const byte of buf){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}if(bits)out+=alphabet[(value<<(5-bits))&31];return out;}
export function newTotpSecret(){return base32(randomBytes(20));}
export function totp(secret,step){let bits=0,value=0,out=[];for(const c of secret){const n=alphabet.indexOf(c);assert(n>=0,400,'Invalid authenticator secret');value=(value<<5)|n;bits+=5;if(bits>=8){out.push((value>>>(bits-8))&255);bits-=8;}}const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));const mac=createHmac('sha1',Buffer.from(out)).update(b).digest(),offset=mac[mac.length-1]&15;return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
export function verifyTotp(secret,code,last=-1,now=Date.now()){if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;const step=Math.floor(now/30000);for(const n of [step,step-1,step+1])if(n>last&&timingSafeEqual(Buffer.from(totp(secret,n)),Buffer.from(code)))return n;return null;}
export function consumeFactor(db,user,code){const factor=db.prepare('SELECT * FROM two_factor WHERE user_id=?').get(user);if(!factor)return true;const step=verifyTotp(factor.secret,code,factor.last_step);if(step!==null)return !!db.prepare('UPDATE two_factor SET last_step=? WHERE user_id=? AND last_step<?').run(step,user,step).changes;if(typeof code==='string'&&/^[a-f0-9]{24}$/i.test(code))return !!db.prepare('DELETE FROM recovery_codes WHERE user_id=? AND digest=?').run(user,hash(code.toLowerCase())).changes;return false;}
export function enableFactor(db,user,secret,code){const step=verifyTotp(secret,code);assert(step!==null,400,'Invalid authenticator code');const codes=Array.from({length:8},()=>randomBytes(12).toString('hex'));db.exec('BEGIN');try{db.prepare('INSERT INTO two_factor VALUES(?,?,?)').run(user,secret,step);const stmt=db.prepare('INSERT INTO recovery_codes VALUES(?,?)');for(const c of codes)stmt.run(user,hash(c));db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return codes;}
export class Backups{constructor(db,dir,retain){this.db=db;this.dir=dir;this.retain=retain;this.job=null;}async list(){await fs.mkdir(this.dir,{recursive:true,mode:0o700});return (await fs.readdir(this.dir)).filter(x=>/^glc-\d+-[a-f0-9]{8}\.sqlite$/.test(x)).sort().reverse();}create(){if(this.job)return this.job;this.job=(async()=>{await this.list();const name=`glc-${Date.now()}-${randomBytes(4).toString('hex')}.sqlite`,dest=path.join(this.dir,name),tmp=dest+'.tmp';try{await backup(this.db,tmp);await fs.chmod(tmp,0o600);await fs.rename(tmp,dest);for(const old of (await this.list()).slice(this.retain))await fs.rm(path.join(this.dir,old));return name;}finally{await fs.rm(tmp,{force:true});}})().finally(()=>this.job=null);return this.job;}}
export function metricsSampler(){let last=process.cpuUsage(),time=process.hrtime.bigint(),prevBytes=0,prevAt=Date.now(),cpu=0,bps=0;return bytes=>{const now=Date.now();if(now-prevAt>=1000){const t=process.hrtime.bigint(),d=process.cpuUsage(last);cpu=(d.user+d.system)/Number(t-time)*100000;bps=(bytes-prevBytes)*1000/(now-prevAt);last=process.cpuUsage();time=t;prevAt=now;prevBytes=bytes;}return {processCpuPct:Math.round(cpu*10)/10,processRss:process.memoryUsage().rss,hostMemory:os.totalmem(),hostFreeMemory:os.freemem(),outboundBytesPerSec:Math.round(bps),uptime:process.uptime()};};}
