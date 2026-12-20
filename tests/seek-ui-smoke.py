"""Isolated Chromium test: actual app UI + mocked MediaElement/HLS timeline."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, math
root=Path(__file__).resolve().parents[1] / 'public'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1280,'height':720},has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 try:
  page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
  page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
  page.evaluate('''() => {
   const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});
   window.media={time:37,end:90,paused:true,ready:4,playCalls:0};
   const proto=HTMLMediaElement.prototype;
   for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>media.end],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>media.end})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});
   proto.canPlayType=()=> 'probably';proto.load=()=>{};proto.play=function(){media.paused=false;media.playCalls++;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};
   window.fetch=async u=>{let data={};if(String(u).endsWith('/play'))data={url:'https://example.invalid/stream/test/index.m3u8',lease:'test',duration:7829,buffered:90,complete:false};return new Response(JSON.stringify(data),{status:200});};
  }''')
  source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
  page.add_script_tag(content=source+'\nwindow.testState=state;window.testStart=startPlayer;window.testStop=stopPlayer;window.testApply=applyRoom;')
  page.evaluate('''() => {testState.server={origin:'https://example.invalid',info:{timelineThumbnails:false}};testState.user={id:'u1',username:'viewer',role:'member'};testState.token='fake';testStart('vod','m1','Movie title','',0,null);}''')
  page.wait_for_function("testState.player?.duration===7829 && !document.querySelector('#seek').disabled")
  page.evaluate('testState.player.ensureSeekPackage=()=>{};media.time=37')
  assert page.locator('#seek').get_attribute('aria-valuemax')=='7829'
  assert page.locator('#time').inner_text().endswith('2:10:29')
  assert page.locator('html').evaluate("e=>getComputedStyle(e).fontFamily").startswith('"Inter Variable"')
  def click_fraction(frac):
   r=page.locator('#seek').bounding_box();page.mouse.move(r['x']+r['width']*frac,r['y']+r['height']/2);page.mouse.down();page.mouse.up()
  def pending():return page.evaluate('testState.player.pendingSeek?.target ?? null')
  def current():return page.evaluate('media.time')
  # Full source duration remains stable while the media element reports only 90 seconds.
  click_fraction(.5); assert abs(pending()-3914.5)<4,(pending(),current())
  assert current()==37;assert page.evaluate('media.paused');assert 'Preparing' in page.locator('#player-status').inner_text()
  page.evaluate("() => {media.end=4000;document.querySelector('#video').dispatchEvent(new Event('durationchange'));}")
  assert pending() is None;assert abs(current()-3914.5)<4;assert not page.evaluate('media.paused')
  # Actual pointer jumps to 25% of entire movie, not 25% of the 4000-second playlist.
  click_fraction(.25); assert abs(current()-1957.25)<4,(current(),pending())
  # Newer request supersedes a pending one; no clamp to the old playlist edge.
  click_fraction(.9); assert abs(pending()-7046.1)<4;assert abs(current()-1957.25)<4
  click_fraction(.1); assert pending() is None; assert abs(current()-782.9)<4;assert not page.evaluate('media.paused')
  # Drag preview must not seek before pointer release and timeupdate may not overwrite it.
  r=page.locator('#seek').bounding_box();page.mouse.move(r['x']+r['width']*.1,r['y']+r['height']/2);page.mouse.down();page.mouse.move(r['x']+r['width']*.4,r['y']+r['height']/2)
  before=current();page.evaluate("document.querySelector('#video').dispatchEvent(new Event('timeupdate'))")
  assert current()==before;assert abs(float(page.locator('#seek').evaluate('e=>e.value'))-3131.6)<4
  page.mouse.up();assert abs(current()-3131.6)<4
  # Focused scrubber keeps tracking real playback; paused seeking remains paused.
  page.evaluate("() => {media.time=3200;document.querySelector('#video').dispatchEvent(new Event('timeupdate'));}")
  assert float(page.locator('#seek').evaluate('e=>e.value'))==3200
  page.locator('#toggle').click();assert page.evaluate('media.paused');click_fraction(.8);assert pending() is not None
  page.evaluate("() => {media.end=7000;document.querySelector('#video').dispatchEvent(new Event('durationchange'));}")
  assert pending() is None;assert abs(current()-6263.2)<4;assert page.evaluate('media.paused')
  # Keyboard Home / End works; touch mapping works in mobile viewport.
  page.locator('#seek').focus();page.keyboard.press('Home');assert current()==0
  page.keyboard.press('End');assert pending()==7829
  page.evaluate("() => {media.end=7829;document.querySelector('#video').dispatchEvent(new Event('durationchange'));}");assert current()==7829
  page.set_viewport_size({'width':390,'height':844});r=page.locator('#seek').bounding_box();page.touchscreen.tap(r['x']+r['width']*.5,r['y']+r['height']/2);assert abs(current()-3914.5)<20,current()
  assert page.locator('.video-shell').bounding_box()['width']==390
  # TV remote: horizontal arrows scrub; vertical arrows move focus out of the slider.
  page.set_viewport_size({'width':1920,'height':1080});page.evaluate("setInterfaceMode('tv')");page.locator('#seek').focus();before=current();page.keyboard.press('ArrowRight');assert abs(current()-before-10)<.1
  before=current();page.keyboard.press('ArrowDown');assert current()==before;assert not page.locator('#seek').evaluate('e=>e===document.activeElement');assert page.locator('.cinema-buttons').evaluate('e=>e.contains(document.activeElement)');assert page.locator('.video-shell').bounding_box()['width']==1920;page.evaluate("setInterfaceMode('pc')");page.set_viewport_size({'width':390,'height':844})
  page.evaluate('testStop()');assert not page.evaluate('!!testState.player')
  # HLS.js: a reported media range alone is insufficient while the playlist is incomplete.
  page.evaluate("""() => {HTMLMediaElement.prototype.canPlayType=()=>'';media.time=37;media.end=7829;media.paused=true;
   window.Hls=class {static Events={LEVEL_UPDATED:'level',ERROR:'error'};static isSupported(){return true;}constructor(){this.handlers={};}loadSource(){}attachMedia(){}on(n,fn){this.handlers[n]=fn;}destroy(){}update(d){this.handlers.level(null,{details:d});}};
   testStart('vod','m1','HLS movie','',0,null);}""")
  page.wait_for_function('!!testState.player?.hls')
  page.evaluate('testState.player.ensureSeekPackage=()=>{};media.time=37')
  click_fraction(.5);assert pending() is not None;assert current()==37
  page.evaluate('testState.player.hls.update({edge:4000,totalduration:4000,live:true})');assert pending() is None;assert abs(current()-3914.5)<20
  page.evaluate('testStop()');page.wait_for_function('!testState.player')
  # Room guests receive the actual target and wait for it instead of clamping.
  page.evaluate("""() => {HTMLMediaElement.prototype.canPlayType=()=> 'probably';media.time=37;media.end=90;media.paused=true;
   window.roomFixture={id:'r1',name:'Room',role:'member',mediaType:'vod',mediaId:'m1',position:0,playing:false,anchor:Date.now(),serverNow:Date.now(),revision:1,members:[{id:'u1',username:'viewer',online:true,role:'member'}],messages:[]};
   window.fetch=async u=>{let data={};if(String(u).endsWith('/play'))data={url:'https://example.invalid/stream/test/index.m3u8',lease:'test',duration:7829,buffered:90,complete:false};else if(String(u).endsWith('/rooms/r1'))data=roomFixture;else if(String(u).endsWith('/events'))return new Response('',{status:503});return new Response(JSON.stringify(data),{status:200});};testStart('vod','m1','Room movie','',0,roomFixture);}""")
  page.wait_for_function('testState.player?.duration===7829');page.evaluate('testState.player.ensureSeekPackage=()=>{};media.time=37');assert page.locator('#seek').is_disabled()
  page.evaluate("() => {roomFixture={...roomFixture,revision:2,position:3600};testApply(roomFixture,testState.player);}")
  assert pending()==3600;assert current()!=3600
  page.evaluate("() => {media.end=4000;document.querySelector('#video').dispatchEvent(new Event('durationchange'));}");assert current()==3600;assert pending() is None;assert page.evaluate('media.paused')
  page.evaluate('testStop()');page.wait_for_function('!testState.player')
  assert not errors,errors
  print('PASS scrubber: full 7829s clock with partial 90s HLS, exact pointer fractions, pending seek, replacement, drag preview, focused time updates, pause intent, keyboard, mobile touch, full-width layout, HLS.js playlist availability and room guest synchronization. Mock media only.')
 finally:b.close()
