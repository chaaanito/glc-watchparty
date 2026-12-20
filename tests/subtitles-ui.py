"""Chromium native WebVTT track rendering/selection with mocked media API."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_default_timeout(8000)
 page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
 page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
 page.evaluate('''()=>{const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.calls=[];window.media={time:22,paused:true};const proto=HTMLMediaElement.prototype;for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>100],['paused',()=>media.paused],['readyState',()=>4],['seekable',()=>({length:1,start:()=>0,end:()=>100})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});proto.canPlayType=()=>'';proto.load=()=>{};proto.play=function(){media.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};window.Hls=class{static Events={LEVEL_UPDATED:'level',ERROR:'error',FRAG_LOADED:'frag'};static isSupported(){return true;}loadSource(){}attachMedia(){}on(){}destroy(){}};window.fixtureRoom={id:'r',name:'Watch party',owner:'host',role:'member',mediaType:'vod',mediaId:'m',mediaKind:'anime',position:22,playing:false,anchor:Date.now(),revision:1,members:[],messages:[]};window.fetch=async(u,o={})=>{const p=new URL(u).pathname.replace('/api/v1','');calls.push(p);let data={};if(p.endsWith('/tracks'))data={status:'ready',streams:{audio:[]},subtitles:[{id:'eng',label:'English (embedded)',language:'eng'},{id:'jpn',label:'Japanese (external)',language:'jpn'},{id:'bad',label:'Unavailable',language:'und'}]};else if(p.endsWith('/subtitles/bad'))return new Response('',{status:422});else if(p.includes('/subtitles/'))return new Response('WEBVTT\\n\\n00:00:20.000 --> 00:00:25.000\\n'+p.split('/').pop()+'\\n',{headers:{'Content-Type':'text/vtt'}});else if(p==='/play')data={url:'https://test.invalid/stream/original/index.m3u8',lease:'original',packageKey:'k',duration:100,offset:0,buffered:100,complete:true,quality:'original'};else if(p==='/rooms/r')data=fixtureRoom;else if(p==='/rooms/r/events')return new Response('',{status:503});return new Response(JSON.stringify({...data,serverNow:Date.now()}),{status:200});};}''')
 source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
 lib=(root/'library.js').read_text().replace('export ','')
 page.add_script_tag(content=lib+'\n'+source+'\nwindow.test={state,startPlayer,stopPlayer,setInterfaceMode};')
 page.evaluate("test.state.server={origin:'https://test.invalid',info:{}};test.state.user={id:'u',role:'member'};test.state.token='fake';test.startPlayer('vod','m','Movie','',22,null,{initialPaused:true})")
 page.wait_for_function("test.state.player?.lease==='original'")
 def choose(id):
  page.locator('#subtitle-open').click();page.locator('#player-subtitle-select').select_option(id);page.locator('#subtitle-apply').click()
 def wait_sub(id):
  page.wait_for_function('id=>test.state.player?.subtitleId===id && !document.querySelector("#subtitle-dialog").open',arg=id)
 choose('eng');wait_sub('eng')
 assert page.evaluate("document.querySelector('video track').track.cues[0].text==='eng'")
 assert page.evaluate("document.querySelector('video track').track.mode==='showing'")
 page.evaluate('test.state.player.sourceOffset=10;test.state.player.shiftSubtitles()')
 assert page.evaluate("document.querySelector('video track').track.cues[0].startTime===10")
 choose('jpn');wait_sub('jpn')
 assert page.locator('video track').count()==1
 assert page.evaluate("document.querySelector('video track').track.cues[0].startTime===10&&document.querySelector('video track').track.cues[0].text==='jpn'")
 choose('bad');page.wait_for_function("document.querySelector('#subtitle-status').textContent.includes('422')")
 assert page.evaluate("test.state.player.subtitleId==='jpn'&&document.querySelector('video track').track.mode==='showing'")
 page.keyboard.press('Escape');assert page.locator('#subtitle-dialog').is_hidden()
 choose('');wait_sub('');assert page.locator('video track').count()==0
 assert page.evaluate("calls.filter(x=>x==='/play').length===1&&media.paused&&media.time===22")
 # Anonymous room viewer may change local subtitles but cannot issue room commands.
 page.evaluate("test.state.user={id:'guest',role:'guest'};test.startPlayer('vod','m','Anime','',22,fixtureRoom,{episodeInfo:{kind:'anime'}})")
 page.wait_for_function("test.state.player?.roomId==='r'&&test.state.player.lease")
 page.set_viewport_size({'width':1920,'height':1080});page.evaluate("test.setInterfaceMode('tv')")
 choose('eng');wait_sub('eng');assert page.evaluate("JSON.parse(localStorage.getItem('glc-anime-tracks')).subtitle==='eng'")
 assert page.evaluate("!calls.some(x=>x==='/rooms/r/control')")
 page.evaluate("test.stopPlayer()")
 page.evaluate("test.state.user={id:'u',role:'member'};test.startPlayer('live','ch','Live','',0,null)")
 page.wait_for_function("test.state.player?.type==='live'");assert page.locator('#subtitle-open').count()==0
 assert not errors,errors
 b.close();print('PASS subtitle selector: native WebVTT cues, track switch/off, seek offsets, failure preserves active track, no lease restart, guest-local anime preference, mobile/TV and live exclusion (mock media/API).')
