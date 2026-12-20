import path from 'node:path';
// Keep numbering schemes separate: -1 absolute, -2 OVA, -3 ONA, 0 specials.
// Do not infer a number from resolution, year, hash, or a bare movie title.
export function identifyAnime(file,root){
 const parts=path.relative(root,file).split(path.sep),dirs=parts.slice(0,-1);
 const clean=s=>s.replace(/^(?:\s*\[[^\]]+\]\s*)+/,'').replace(/ \[wp-[a-f0-9-]{36}\]$/i,'').replace(/[._]/g,' ').replace(/\s+/g,' ').trim();
 const base=clean(path.basename(file,path.extname(file))).replace(/\s*(?:\[[^\]]*\]|\([^)]*(?:\d{3,4}p|HEVC|x26[45]|WEB|BluRay|BDRip)[^)]*\))\s*$/gi,'').replace(/\s+(?:1080p|2160p|720p|480p|WEB[- ]?DL|BluRay|x26[45]|HEVC)\b.*$/i,'').trim();
 const stripped=base.replace(/(?:\s*\[[^\]]*\])+\s*$/g,'').trim();
 const categoryDir=dirs.findLast(d=>/^(?:ova|ona|specials?)$/i.test(d));const implicitSeason=categoryDir?/^ova$/i.test(categoryDir)?-2:/^ona$/i.test(categoryDir)?-3:0:null;
 const seasonDir=dirs.map(d=>d.match(/^(?:season|s)\s*(\d{1,3})$/i)).find(Boolean);
 const knownFolder=dirs.filter(d=>!/^\s*(?:season\s*\d+|s\d+|specials?|ova|ona|anime movies|movies|films)$/i.test(d)&&! /\[wp-[a-f0-9-]{36}\]$/i.test(d)).at(-1);
 const folder=knownFolder?clean(knownFolder):'';
 const make=(name,season,episode)=>{const series=clean(name||folder).replace(/\s+-\s*$/,'').trim();if(!series||!Number.isSafeInteger(episode)||episode<0||episode>99999)return null;const code=season===-1?'EP '+String(episode).padStart(2,'0'):season===-2?'OVA '+episode:season===-3?'ONA '+episode:`S${String(season).padStart(2,'0')}E${String(episode).padStart(2,'0')}`;return {title:`${series} ${code}`,series,season,episode,year:null};};
 const movieDir=dirs.some(d=>/^(?:anime movies|movies|films)$/i.test(d));
 let m,hit;
 if((m=stripped.match(/^(.*?)\s*S(\d{1,3})\s*EP?(\d{1,5})(?:v\d+)?(?:\b|$)/i)))hit=make(m[1],+m[2],+m[3]);
 else if((m=stripped.match(/^(.*?)\s+Season\s*(\d{1,3})\s+Episode\s*(\d{1,5})(?:\b|$)/i)))hit=make(m[1],+m[2],+m[3]);
 else if((m=stripped.match(/^(.*?)\s*(?:-\s*)?\b(OVA|ONA|SP|Special)\s*[- ]?(\d{1,4})(?:v\d+)?(?:\b|$)/i)))hit=make(m[1],/^ova$/i.test(m[2])?-2:/^ona$/i.test(m[2])?-3:0,+m[3]);
 else if((m=stripped.match(/^(.*?)\s+-\s+(\d{1,5})(?:v\d+)?(?:\s|$)/i)))hit=make(m[1],seasonDir?+seasonDir[1]:implicitSeason??-1,+m[2]);
 else if(folder&&(m=stripped.match(/^(?:episode\s*|ep\s*)?(\d{1,5})(?:v\d+)?$/i)))hit=make(folder,seasonDir?+seasonDir[1]:implicitSeason??-1,+m[1]);
 if(hit&&!movieDir)return hit;
 const year=stripped.match(/\s*\((19\d\d|20\d\d)\)$/);return {title:(year?stripped.slice(0,year.index):stripped)||path.basename(file),series:null,season:null,episode:null,year:year?+year[1]:null};
}
// On-demand lookup only. Never download or persist an AniList catalog.
export async function lookupAnime(title,fetcher=fetch){
 const query=String(title||'').trim().slice(0,160);if(!query)return [];
 const response=await fetcher('https://graphql.anilist.co',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({query:'query ($search: String) { Page(page: 1, perPage: 5) { media(search: $search, type: ANIME) { id title { romaji english native } format status episodes genres startDate { year month day } coverImage { medium } description(asHtml: false) } } }',variables:{search:query}})});
 if(!response.ok){await response.body?.cancel();throw Error('AniList HTTP '+response.status);}
 const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>128*1024)throw Error('AniList response too large');chunks.push(Buffer.from(chunk));}const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(data.errors?.length||!Array.isArray(data.data?.Page?.media))throw Error('AniList lookup failed');
 const str=x=>typeof x==='string'?x.slice(0,200):'';return data.data.Page.media.slice(0,5).filter(x=>Number.isSafeInteger(x.id)&&x.id>0).map(x=>({id:x.id,romaji:str(x.title?.romaji),english:str(x.title?.english),native:str(x.title?.native),format:str(x.format),status:str(x.status),episodes:Number.isSafeInteger(x.episodes)&&x.episodes>0?x.episodes:null,...(Array.isArray(x.genres)?{genres:x.genres.slice(0,20).map(str)}:{}),...(Number.isSafeInteger(x.startDate?.year)?{release:String(x.startDate.year)}:{}),...(typeof x.description==='string'?{overview:x.description.replace(/<[^>]*>/g,' ').slice(0,1200)}:{}),...(typeof x.coverImage?.medium==='string'&&/^https:\/\/s4?\.anilist\.co\//.test(x.coverImage.medium)?{cover:x.coverImage.medium.slice(0,500)}:{})}));
}
