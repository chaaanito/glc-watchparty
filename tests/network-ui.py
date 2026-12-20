"""In-memory Chromium: network buffer tuning and host hold/recovery with mock media/API."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
    page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
    page.evaluate('''()=>{const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.media={time:20,paused:true,ready:4};window.policy={adaptiveBuffer:true,bandwidthDetection:true,smartPrefetch:true,bufferMin:15,bufferMax:120,bufferMB:64,backBuffer:30,heartbeat:10,roomBufferSync:'host',roomBufferGrace:0,roomResumeCountdown:1,networkArtwork:true,lazyArtwork:true};window.r={id:'r',name:'Party',owner:'host',role:'host',mediaType:'vod',mediaId:'movie',position:20,playing:true,anchor:Date.now(),revision:1,bufferPolicy:'host',buffering:false,members:[],messages:[]};window.calls=[];
    const proto=HTMLMediaElement.prototype;for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>100],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>100})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});proto.canPlayType=()=>'';proto.load=()=>{};proto.play=function(){media.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};window.Hls=class{static Events={LEVEL_UPDATED:'level',ERROR:'error',FRAG_LOADED:'frag'};static isSupported(){return true;}constructor(cfg){this.config=cfg;this.handlers={};window.hls=this;}loadSource(){}attachMedia(){}on(n,fn){this.handlers[n]=fn;}destroy(){}};
    window.fetch=async(u,o={})=>{let p=new URL(u).pathname.replace('/api/v1',''),body=o.body?JSON.parse(o.body):{};calls.push([p,body]);let data={};if(p==='/play')data={url:'https://test.invalid/stream/lease/index.m3u8',lease:'lease',packageKey:'k',duration:100,offset:0,buffered:100,complete:true,bitrate:4e6,policy};else if(p==='/rooms/r/buffer'){if(body.action==='waiting'){r={...r,position:body.position,playing:false,buffering:true,revision:r.revision+1,anchor:Date.now()};}else{r={...r,playing:true,buffering:false,revision:r.revision+1,anchor:Date.now()+1000};}data=r;}else if(p==='/rooms/r')data=r;else if(p==='/play/heartbeat')data={ok:true,policy};else if(p==='/rooms/r/events')return new Response('',{status:200});return new Response(JSON.stringify({...data,serverNow:Date.now()}),{status:200});};}''')
    source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
    page.add_script_tag(content=source+'\nwindow.test={state,startPlayer,stopPlayer,hlsBufferConfig,slowConnection,bandwidthEstimate};')
    page.evaluate("test.state.server={origin:'https://test.invalid',info:{playbackPolicy:policy}};test.state.user={id:'host',role:'member'};test.state.token='fake';test.startPlayer('vod','movie','Movie','',20,r)")
    page.wait_for_function('test.state.player?.lease&& !test.state.player.pendingSeek')
    assert page.evaluate('hls.config.maxBufferSize')==64*1048576
    page.evaluate("hls.handlers.frag(null,{frag:{duration:4,stats:{loaded:2000000,loading:{start:0,end:5000}}}})")
    assert page.evaluate('test.bandwidthEstimate()')==3200000
    assert page.evaluate('hls.config.maxBufferLength')==120
    assert page.evaluate('test.hlsBufferConfig({...policy,smartPrefetch:false},\'vod\',4e6,3e6).maxBufferLength')==15
    page.evaluate("media.time=22;media.ready=2;document.querySelector('#video').dispatchEvent(new Event('waiting'))")
    page.wait_for_function('r.buffering&&media.paused')
    assert abs(page.evaluate('r.position')-22)<.01
    assert page.locator('#room-buffer-status').is_visible()
    assert 'Waiting for host' in page.locator('#room-buffer-status').inner_text()
    page.evaluate("media.ready=4;document.querySelector('#video').dispatchEvent(new Event('canplay'))")
    page.wait_for_function('r.playing&&!r.buffering&&r.revision===3')
    assert page.evaluate('media.paused')
    page.wait_for_function('!media.paused',timeout=5000)
    assert page.evaluate('calls.filter(x=>x[0]===\'/rooms/r/buffer\').map(x=>x[1].action)')==['waiting','ready']
    page.evaluate('test.stopPlayer()');page.wait_for_function('!test.state.player');assert not errors,errors
    b.close();print('PASS adaptive HLS fragment measurements, bounded forward buffer, host freeze at actual timestamp, visible room hold, and countdown resume.')
