from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1] / 'public'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1280,'height':720})
 try:
  page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
  page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
  page.evaluate('''() => {const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.fetch=async (u,opts)=>{if(String(u).endsWith('/play'))return new Response(JSON.stringify({status:'pending'}),{status:202});if(String(u).endsWith('/events'))return new Response('',{status:503});if(String(u).endsWith('/rooms/r1'))return new Response(JSON.stringify(window.fixtureRoom),{status:200});return new Response('{}',{status:200});};}''')
  source=(root/'app.js').read_text();source=source[source.index('\n')+1:];assert source.endswith('boot();\n') or source.endswith('boot();');source=source.rsplit('boot();',1)[0]
  page.add_script_tag(content=source+'''\nwindow.testState=state;window.testStart=startPlayer;window.testStop=stopPlayer;window.testApply=applyRoom;''')
  page.evaluate('''() => {testState.server={origin:'https://example.invalid',info:{timelineThumbnails:false}};testState.user={id:'u1',username:'viewer',role:'member'};testState.token='fake';window.fixtureRoom={id:'r1',name:'Friday night',role:'host',mediaType:'vod',mediaId:'m1',position:0,playing:false,anchor:Date.now(),serverNow:Date.now(),revision:1,members:[{id:'u1',username:'viewer',online:true,role:'host'}],messages:[],invite:'test-code'};testStart('vod','m1','Movie title','',0,fixtureRoom);}''')
  page.locator('#room-open').wait_for(timeout=3000)
  assert page.locator('aside').count()==0
  assert page.locator('.header').count()==0
  assert page.locator('#room-dialog').is_hidden()
  assert page.locator('#options-dialog').is_hidden()
  def check_size(w,h):
   box=page.locator('.video-shell').bounding_box(); assert box and abs(box['width']-w)<1 and abs(box['height']-h)<1, box
  check_size(1280,720)
  page.locator('#room-open').click();assert page.locator('#room-dialog').is_visible();assert page.locator('#invite-code').input_value()=='test-code';check_size(1280,720)
  page.keyboard.press('Escape');assert page.locator('#room-dialog').is_hidden();assert page.locator('#room-open').evaluate('(el)=>el===document.activeElement')
  page.locator('#player-options').click();assert page.locator('#options-dialog').is_visible();assert page.locator('#cast').is_visible();page.locator('#options-close').click();assert page.locator('#options-dialog').is_hidden()
  page.set_viewport_size({'width':390,'height':844});check_size(390,844);assert page.evaluate('document.documentElement.scrollWidth===390')
  page.locator('#room-open').click();assert page.locator('#room-dialog .room-users').is_visible();assert page.locator('#room-dialog #chat, #room-dialog .chat').count()==0;page.locator('#room-close').click()
  page.evaluate('''() => {testApply({...fixtureRoom,role:'member',revision:2},testState.player); }''');assert page.locator('#toggle').is_disabled();assert page.locator('#seek').is_disabled()
  page.evaluate('() => {testStop()}');assert not page.locator('body').evaluate("e=>e.classList.contains('playback-mode')")
  page.evaluate("() => {testStart('vod','m1','Solo movie','',0,null)}");page.locator('#player-options').wait_for();assert page.locator('#room-dialog').count()==0;check_size(390,844)
  print('PASS in-memory DOM smoke: full viewport desktop/mobile, no rails, room/options dialogs, focus restore, role controls, solo layout, stop cleanup. Mock API; no real media.')
 finally:b.close()
