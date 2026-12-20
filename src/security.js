import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const token=()=>randomBytes(32).toString('base64url');
export const hash=s=>createHash('sha256').update(s).digest('hex');
export class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
export function assert(condition,status,message){if(!condition)throw new HttpError(status,message);}
export async function passwordHash(p){assert(typeof p==='string'&&p.length>=6&&p.length<=128,400,'Password must have 6–128 characters');const salt=randomBytes(16);const key=await derive(p,salt,64,{N:32768,r:8,p:1,maxmem:64*1024**2});return `${salt.toString('hex')}:${key.toString('hex')}`;}
export async function passwordCheck(p,stored){if(typeof p!=='string'||p.length>128)return false;const [s,k]=stored.split(':');const expected=Buffer.from(k,'hex');const actual=await derive(p,Buffer.from(s,'hex'),64,{N:32768,r:8,p:1,maxmem:64*1024**2});return expected.length===actual.length&&timingSafeEqual(expected,actual);}
export function limiter(max,windowMs){const entries=new Map();return key=>{const now=Date.now();if(entries.size>=10000){for(const [k,v] of entries)if(v.end<=now)entries.delete(k);assert(entries.size<10000||entries.has(key),429,'Rate limit capacity reached');}let item=entries.get(key);if(!item||item.end<=now){item={n:0,end:now+windowMs};entries.set(key,item);}assert(++item.n<=max,429,'Too many requests');};}
export function text(v,max=200){return typeof v==='string'?v.trim().slice(0,max):'';}
