"""Browser DOM integration with mocked media engines and offset HLS packages."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 try:
  page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>');page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
  page.evaluate('''() => {
   const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});
   window.media={time:0,end:90,paused:true,ready:4,engine:'native',requested:[],released:[]};
   const proto=HTMLMediaElement.prototype;
   function source(url){if(!url)return;media.time=0;media.end=url.includes('/tail/')?500:90;}
   for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>media.end],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>media.end})],['src',()=>'',source]])Object.defineProperty(proto,key,{configurable:true,get,set});
   proto.canPlayType=()=>media.engine==='native'?'probably':'';proto.load=()=>{};proto.play=function(){media.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};
   window.Hls=class {static Events={LEVEL_UPDATED:'level',ERROR:'error'};static isSupported(){return true;}constructor(opts){this.opts=opts;this.handlers={};}loadSource(url){source(url);}attachMedia(){}on(n,fn){this.handlers[n]=fn;}destroy(){}};
   window.fetch=async (u,opts={})=>{let data={};if(String(u).endsWith('/play')){const at=JSON.parse(opts.body).position;media.requested.push(at);const tail=at>100;const k=tail?'tail':'full';data={url:'https://example.invalid/stream/'+k+'/index.m3u8',lease:k,packageKey:k,duration:7829,offset:tail?3900:0,buffered:tail?500:90,complete:false};}else if(String(u).endsWith('/play/release'))media.released.push(JSON.parse(opts.body).lease);return new Response(JSON.stringify(data),{status:200});};
  }''')
  source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0];page.add_script_tag(content=source+'\nwindow.testState=state;window.testStart=startPlayer;window.testStop=stopPlayer;window.clock=movieClock;')
  page.evaluate("testState.server={origin:'https://example.invalid',info:{timelineThumbnails:false}};testState.user={id:'u1',role:'member'};testState.token='fake';")
  for engine in ['native','hls']:
   page.evaluate("engine=>{media.engine=engine;testStart('vod','m1','Movie','',0,null);}",engine);page.wait_for_function('testState.player?.duration===7829&&!testState.player.pendingSeek')
   r=page.locator('#seek').bounding_box();assert r['height']>=44,r;assert page.locator('#seek').evaluate('e=>e.tagName')=='DIV';assert page.locator('#seek').evaluate('e=>getComputedStyle(e).touchAction')=='none'
   page.locator('#toggle').click();assert page.evaluate('media.paused')
   page.touchscreen.tap(r['x']+r['width']*.5,r['y']+r['height']/2);page.wait_for_function('testState.player.sourceOffset===3900&&!testState.player.pendingSeek')
   assert abs(page.evaluate('clock(testState.player)')-3914.5)<20
   assert abs(page.evaluate('media.time')-14.5)<20;assert page.evaluate('media.paused');assert page.locator('#seek').get_attribute('aria-valuemax')=='7829'
   if engine=='hls':assert abs(page.evaluate('testState.player.hls.opts.startPosition')-14.5)<20
   page.wait_for_function("media.released.includes('full')")
   page.locator('#seek').focus();page.keyboard.press('Home');page.wait_for_function('testState.player.sourceOffset===0&&!testState.player.pendingSeek');assert page.evaluate('clock(testState.player)')==0
   page.evaluate('testStop()');page.wait_for_function('!testState.player')
  # Native Safari-style stale EVENT range: backend has published the requested
  # position in the same package, but the media element still has the old playlist.
  page.evaluate("""() => {media.engine='native';media.ready=4;media.time=0;media.paused=true;media.end=90;media.sameRequests=0;const original=fetch;window.fetch=async(u,opts={})=>{if(String(u).endsWith('/play')){const at=JSON.parse(opts.body).position;media.sameRequests++;return Response.json({url:'https://example.invalid/stream/same-'+media.sameRequests+'/index.m3u8',lease:'same-'+media.sameRequests,packageKey:'same',duration:7829,offset:0,buffered:at>90?500:90,complete:false});}return original(u,opts);};Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,get:()=>'',set:url=>{if(url){media.time=0;media.end=url.includes('same-1/')?90:500;}}});testStart('vod','m1','Movie','',0,null);}""")
  page.wait_for_function("testState.player?.packageKey==='same'&&!testState.player.pendingSeek");page.locator('#toggle').click();page.evaluate('testState.player.requestSeek(300)');page.wait_for_function("testState.player.lease==='same-2'&&!testState.player.pendingSeek");assert page.evaluate('clock(testState.player)')==300;assert page.evaluate('media.paused');assert page.evaluate('media.sameRequests')==2
  page.evaluate('testStop()');page.wait_for_function('!testState.player')
  assert not errors,errors
  print('PASS offset package switching, mobile touch, native HLS and HLS.js relative seek, full movie clock, pause preservation, lease release, backward seek to original package, and same-package native HLS refresh.',flush=True)
 finally:b.close()
