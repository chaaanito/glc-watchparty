from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 try:
  page.set_content('<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="app"></div><div id="toast"></div></body></html>')
  page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
  page.evaluate('''() => {const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.calls=[];window.fetch=async(u,opts)=>{window.calls.push([String(u),opts?.method]);if(String(u).endsWith('/play'))return new Response(JSON.stringify({status:'pending'}),{status:202});if(String(u).endsWith('/events'))return new Response('',{status:503});if(String(u).endsWith('/rooms/r1'))return new Response(JSON.stringify(window.fixtureRoom),{status:200});return new Response('{}',{status:200});};}''')
  source=(root/'app.js').read_text();source=source[source.index('\n')+1:].rsplit('boot();',1)[0]
  page.add_script_tag(content=source+'''\nwindow.testState=state;window.testStart=startPlayer;window.testStop=stopPlayer;window.testApply=applyRoom;''')
  page.evaluate('''() => {testState.server={origin:'https://example.invalid',info:{timelineThumbnails:false}};testState.user={id:'u1',username:'viewer',role:'member'};testState.token='fake';window.fixtureRoom={id:'r1',name:'Friday night',role:'host',mediaType:'vod',mediaId:'m1',position:0,playing:false,anchor:Date.now(),serverNow:Date.now(),revision:1,members:[{id:'u1',username:'viewer',online:true,role:'host'}],messages:[],invite:'test-code'};void testStart('vod','m1','Movie title','',0,fixtureRoom);}''')
  page.locator('#player-lock').wait_for()
  page.locator('#chat-toggle').tap();page.locator('#sidebar-message').fill('unsent message')
  page.evaluate('''() => {window.savedVideo=testState.player.video;window.savedPlayer=testState.player;window.savedTime=savedVideo.currentTime;window.savedPaused=savedVideo.paused}''')
  page.locator('#player-lock').tap();assert page.locator('#player-unlock').is_visible()
  def assert_locked(visible=True):
   assert page.locator('.cinema-stage').evaluate("e=>e.classList.contains('player-locked') && e.classList.contains('controls-hidden')")
   assert page.locator('.cinema-controls').evaluate("e=>e.inert && getComputedStyle(e).visibility==='hidden'")
   assert page.locator('.cinema-top').evaluate('e=>e.inert')
   assert page.locator('#player-unlock').is_visible()==visible
   assert page.locator('#chat-sidebar').is_hidden()
   if visible: assert page.locator('#player-unlock').evaluate('''e=>{const c=getComputedStyle(e), icon=e.querySelector('svg');return e.textContent.trim()==='' && e.getAttribute('aria-label')==='Unlock playback controls' && c.position==='absolute' && c.backgroundColor==='rgba(0, 0, 0, 0)' && c.borderTopWidth==='0px' && c.boxShadow==='none' && e.offsetWidth>=44 && e.offsetHeight>=44 && icon && Number(getComputedStyle(icon).opacity)<=1}''')
   assert page.locator('#player-lock-shield').evaluate('''e=>{const c=getComputedStyle(e);return c.backgroundColor==='rgba(0, 0, 0, 0)' && c.position==='absolute' && e.offsetWidth===e.parentElement.clientWidth && e.offsetHeight===e.parentElement.clientHeight}''')
  assert_locked()
  # Real auto-hide deadline, even when paused. The shield never disappears.
  initial_target=page.locator('#player-unlock').bounding_box()
  initial_stage=page.locator('.cinema-stage').bounding_box()
  page.locator('#player-unlock').wait_for(state='hidden',timeout=4500);assert_locked(False)
  assert page.locator('.cinema-stage').bounding_box()==initial_stage
  page.mouse.move(200,400)
  page.evaluate("() => {testState.player.revealControls();savedVideo.dispatchEvent(new Event('pause'));testApply({...fixtureRoom,serverNow:Date.now()},testState.player)}")
  assert_locked(False)
  # Even tapping the previous button position must only reveal, not unlock.
  page.touchscreen.tap(initial_target['x']+initial_target['width']/2,initial_target['y']+initial_target['height']/2);assert_locked()
  page.locator('#player-unlock').wait_for(state='hidden',timeout=4500);assert_locked(False)
  page.touchscreen.tap(195,420);assert_locked()
  for x,y in [(195,420),(25,810),(300,790),(380,25)]:page.touchscreen.tap(x,y);assert_locked()
  cdp=page.context.new_cdp_session(page)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':100,'y':450}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':300,'y':700}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});assert_locked()
  page.mouse.move(200,400);page.mouse.dblclick(200,400);page.keyboard.press('Tab');page.keyboard.press('ArrowRight');assert_locked()
  page.evaluate('''() => {testState.player.revealControls();savedVideo.dispatchEvent(new Event('pause'));savedVideo.dispatchEvent(new Event('play'));testApply({...fixtureRoom,revision:2,serverNow:Date.now()},testState.player)}''');assert_locked()
  assert page.evaluate('''() => savedPlayer===testState.player && savedVideo===testState.player.video && savedVideo.currentTime===savedTime && savedVideo.paused===savedPaused && !calls.some(c=>c[0].endsWith('/control'))''')
  page.locator('#player-unlock').tap();assert page.locator('.cinema-controls').is_visible();assert page.locator('#chat-sidebar').is_visible();assert page.locator('#sidebar-message').input_value()=='unsent message';assert not page.locator('.cinema-controls').evaluate('e=>e.inert')
  page.locator('#player-lock').tap();page.keyboard.press('Escape');assert page.locator('#player-unlock').is_hidden();assert page.evaluate('savedPlayer===testState.player')
  # TV directional keys cannot reveal or activate hidden controls; unlock by OK.
  page.set_viewport_size({'width':1920,'height':1080});page.evaluate("() => {testState.tv=true;document.body.classList.add('tv')}")
  page.locator('#player-lock').click();page.keyboard.press('ArrowLeft');assert_locked();assert page.locator('#player-unlock').evaluate('e=>e===document.activeElement')
  page.locator('#player-unlock').wait_for(state='hidden',timeout=4500);assert_locked(False)
  page.keyboard.down('Enter');assert_locked();page.keyboard.down('Enter');assert_locked();page.keyboard.up('Enter');assert_locked()
  assert page.locator('#player-unlock').evaluate('e=>e===document.activeElement');page.keyboard.press('Enter');assert page.locator('#player-unlock').is_hidden();assert page.locator('.cinema-controls').is_visible()
  # Floating icon keeps its accessible focus target without adding a header or panel.
  assert page.locator('#player-unlock').count()==1
  # Locked state is supported when an episode transition reconstructs the player.
  page.evaluate("() => {void testStart('vod','m2','Next episode','',0,null,{locked:true})}");page.locator('#player-unlock').wait_for()
  assert page.locator('.cinema-controls').evaluate('e=>e.inert');assert_locked_stage=page.locator('.cinema-stage').bounding_box();assert page.locator('#player-unlock').evaluate('e=>e.offsetWidth===54 && e.offsetHeight===54');page.locator('#player-unlock').click();assert page.locator('.cinema-stage').bounding_box()==assert_locked_stage
  page.evaluate("() => {void testStart('live','ch1','Live TV','',0,null)}");page.locator('#player-lock').wait_for();page.locator('#player-lock').click();assert page.locator('#player-unlock').is_visible();page.locator('#player-unlock').click();assert page.locator('.cinema-controls').is_visible()
  page.evaluate('() => {void testStop()}');assert not page.locator('body').evaluate("e=>e.classList.contains('playback-mode')")
  print('PASS auto-hide floating unlock icon: real idle timeout, first tap/OK reveals only, held Enter does not unlock, second action unlocks; transparent background, no label, overlay geometry, TV target, unchanged video stage; mobile touches, mouse double click, keyboard/TV focus, playback and room events, chat restoration/draft, transition state, live playback, teardown. Mock API/media.')
 finally:browser.close()
