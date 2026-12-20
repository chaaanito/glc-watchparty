"""Isolated Chromium DOM test: room sidebar and overlay with mocked HLS/API."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1280,'height':720},has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
 page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
 page.evaluate('''()=>{const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.media={time:20,paused:true,ready:4};window.r={id:'r',name:'Party',owner:'host',role:'member',mediaType:'vod',mediaId:'movie',position:20,playing:false,anchor:Date.now(),revision:1,bufferPolicy:'host',buffering:false,members:[{id:'host',username:'Host',role:'host'},{id:'guest',username:'Guest-1',role:'member'}],messages:[{id:1,userId:'host',username:'Host',body:'Old message',created:Date.now()}]};window.calls=[];
 const proto=HTMLMediaElement.prototype;for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>100],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>100})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});proto.canPlayType=()=>'';proto.load=()=>{};proto.play=function(){media.paused=false;return Promise.resolve();};proto.pause=function(){media.paused=true;};window.Hls=class{static Events={LEVEL_UPDATED:'level',ERROR:'error',FRAG_LOADED:'frag'};static isSupported(){return true;}constructor(cfg){this.config=cfg;}loadSource(){}attachMedia(){}on(){}destroy(){}};
 window.fetch=async(u,o={})=>{const path=new URL(u).pathname.replace('/api/v1',''),body=o.body?JSON.parse(o.body):{};calls.push([path,body]);let result={};if(path==='/play')result={url:'https://test.invalid/stream/movie/index.m3u8',lease:'movie',packageKey:'movie',duration:100,offset:0,buffered:100,complete:true};else if(path==='/rooms/r/name'){r.members.find(m=>m.id==='guest').username=body.name;result=r;}else if(path==='/rooms/r/chat'){r.messages.push({id:Math.max(...r.messages.map(m=>m.id))+1,userId:'guest',username:r.members.find(m=>m.id==='guest').username,body:body.message,created:Date.now()});result={ok:true};}else if(path==='/rooms/r')result=r;else if(path==='/rooms/r/events')return new Response('',{status:503});return new Response(JSON.stringify({...result,serverNow:Date.now()}),{status:200});};}''')
 source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
 page.add_script_tag(content=source+'\nwindow.test={state,startPlayer,stopPlayer,applyRoom};')
 page.evaluate("test.state.server={origin:'https://test.invalid',info:{}};test.state.user={id:'guest',username:'Guest-1',role:'guest'};test.state.token='fake';test.startPlayer('vod','movie','Movie','',20,r)")
 page.wait_for_function("test.state.player?.lease==='movie' && !test.state.player.pendingSeek")
 def box():return page.locator('.video-shell').bounding_box()
 assert abs(box()['width']-1280)<1
 assert page.locator('#chat-sidebar').is_hidden()
 assert page.locator('#chat-toggle').evaluate('(e)=>e.nextElementSibling.id==="full"')
 # The room dialog is management only. Incoming chat must not rebuild it.
 page.locator('#room-open').click();assert page.locator('#room-dialog').is_visible()
 assert page.locator('#room-dialog #chat, #room-dialog .chat').count()==0
 assert page.locator('#room-dialog input[name="message"]').count()==0
 assert 'Old message' not in page.locator('#room-dialog').inner_text()
 assert page.locator('#room-dialog .room-users').is_visible()
 assert page.locator('#room-dialog #leave').is_visible()
 page.evaluate('window.roomMemberList=document.querySelector("#room-data .room-users");r.messages.push({id:0,userId:"host",username:"Host",body:"Only sidebar history",created:Date.now()});test.applyRoom({...r,serverNow:Date.now()},test.state.player)')
 assert page.evaluate('document.querySelector("#room-data .room-users")===roomMemberList')
 assert 'Only sidebar history' not in page.locator('#room-dialog').inner_text()
 page.locator('#room-close').click();assert page.locator('#room-dialog').is_hidden()

 page.evaluate('window.originalVideo=document.querySelector("video");window.originalHls=test.state.player.hls;window.playRequests=calls.filter(c=>c[0]==="/play").length')
 page.locator('#chat-toggle').click();assert page.locator('#chat-sidebar').is_visible();assert box()['width']<1000
 assert page.locator('#sidebar-messages').inner_text().find('Old message')>=0
 page.locator('.chat-preferences summary').click();page.locator('#chat-overlay-toggle').check()
 assert page.locator('#chat-overlay').is_hidden() # no replay of old messages
 page.locator('#chat-display-name').fill('Cinema Fan');page.locator('#chat-name button').click();page.wait_for_function("r.members[1].username==='Cinema Fan'")
 page.locator('#sidebar-message').fill('My draft')
 page.evaluate('''()=>{r.messages.push({id:2,userId:'host',username:'Host',body:'<img src=x onerror=alert(1)>',created:Date.now()});test.applyRoom({...r,serverNow:Date.now()},test.state.player)}''')
 assert page.locator('#sidebar-message').input_value()=='My draft'
 assert page.locator('#chat-overlay').is_visible();assert page.locator('#chat-overlay img').count()==0
 assert '<img src=x' in page.locator('#chat-overlay').inner_text()
 page.evaluate('test.applyRoom({...r,serverNow:Date.now()},test.state.player)');assert page.locator('.chat-overlay-message').count()==1
 page.locator('#sidebar-chat button').click();page.wait_for_function("r.messages.some(m=>m.body==='My draft')");page.wait_for_function("document.querySelector('#sidebar-message').value===''")
 page.locator('#chat-overlay-toggle').uncheck();assert page.locator('#chat-overlay').is_hidden()
 page.locator('#chat-overlay-toggle').check();page.locator('#chat-close').click();assert abs(box()['width']-1280)<1
 page.evaluate('''()=>{r.messages.push({id:4,userId:'host',username:'Host',body:'New message',created:Date.now()});test.applyRoom({...r,serverNow:Date.now()},test.state.player)}''')
 assert page.locator('#chat-overlay').is_visible();assert page.locator('#chat-unread').is_visible()
 assert page.evaluate('document.querySelector("video")===originalVideo && test.state.player.hls===originalHls && calls.filter(c=>c[0]==="/play").length===playRequests && media.time===20 && media.paused')
 page.set_viewport_size({'width':390,'height':844});page.locator('#chat-toggle').click();assert abs(box()['width']-390)<1 and box()['height']<500
 assert page.evaluate('document.documentElement.scrollWidth===390');assert page.locator('#sidebar-chat').is_visible()
 page.keyboard.press('Escape');assert page.locator('#chat-sidebar').is_hidden();assert abs(box()['height']-844)<1
 page.set_viewport_size({'width':1920,'height':1080});page.evaluate('setInterfaceMode("tv")');page.locator('#chat-toggle').click();assert box()['width']<1600 and box()['height']==1080
 page.locator('#chat-close').click();assert box()['width']==1920
 page.evaluate('test.stopPlayer()');page.wait_for_function('!test.state.player');assert page.locator('#chat-overlay').is_hidden()
 for role in ['member','admin']:
  page.evaluate("test.state.user={id:'guest',username:'RegisteredViewer',role:"+repr(role)+"};test.startPlayer('vod','movie','Movie','',20,r)")
  page.wait_for_function("test.state.player?.lease==='movie' && !test.state.player.pendingSeek")
  page.locator('#chat-toggle').click();page.locator('.chat-preferences summary').click()
  assert page.locator('#chat-name').count()==0 and page.locator('#chat-overlay-toggle').is_visible()
  page.evaluate('test.stopPlayer()');page.wait_for_function('!test.state.player')
 assert not errors,errors
 b.close();print('PASS chat sidebar desktop, phone, TV; same media/HLS, message draft, rename, overlay toggle and dedup, safe text, unread, focus/escape, teardown (mocked media/API).')
