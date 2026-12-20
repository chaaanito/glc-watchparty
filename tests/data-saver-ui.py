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
    page.evaluate('''()=>{const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.media={time:20,paused:true,ready:4};window.policy={transcoding:true,liveTranscoding:true,adaptiveBuffer:true,bandwidthDetection:true,smartPrefetch:true,bufferMin:15,bufferMax:120,bufferMB:64,backBuffer:30,heartbeat:10,roomBufferSync:'host',roomBufferGrace:0,roomResumeCountdown:1,networkArtwork:true,lazyArtwork:true};window.r={id:'r',name:'Party',owner:'host',role:'host',mediaType:'vod',mediaId:'movie',position:20,playing:true,anchor:Date.now(),revision:1,bufferPolicy:'host',buffering:false,members:[],messages:[]};window.calls=[];
    const proto=HTMLMediaElement.prototype;for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>100],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>100})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});proto.canPlayType=()=>'';proto.load=()=>{};proto.play=function(){media.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};window.Hls=class{static Events={LEVEL_UPDATED:'level',ERROR:'error',FRAG_LOADED:'frag'};static isSupported(){return true;}constructor(cfg){this.config=cfg;this.handlers={};window.hls=this;}loadSource(){}attachMedia(){}on(n,fn){this.handlers[n]=fn;}destroy(){}};
    window.fetch=async(u,o={})=>{let p=new URL(u).pathname.replace('/api/v1',''),body=o.body?JSON.parse(o.body):{};calls.push([p,body]);let data={};if(p==='/play'){const q=['360p','480p'].includes(body.liveMode)?body.liveMode:['360p','480p'].includes(body.quality)?body.quality:'original',saver=q!=='original';data={url:'https://test.invalid/stream/'+(saver?q:'original')+'/index.m3u8',lease:saver?q:'original',packageKey:saver?q:'k',quality:q,...(body.type==='live'?{liveMode:saver?q:'direct',protocol:'hls'}:{}),duration:100,offset:0,buffered:100,complete:true,bitrate:saver?500000:4e6,policy};}else if(p==='/rooms/r/buffer'){if(body.action==='waiting'){r={...r,position:body.position,playing:false,buffering:true,revision:r.revision+1,anchor:Date.now()};}else{r={...r,playing:true,buffering:false,revision:r.revision+1,anchor:Date.now()+1000};}data=r;}else if(p==='/rooms/r')data=r;else if(p==='/play/heartbeat')data={ok:true,policy};else if(p==='/rooms/r/events')return new Response('',{status:200});return new Response(JSON.stringify({...data,serverNow:Date.now()}),{status:200});};}''')
    source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
    page.add_script_tag(content=source+'\nwindow.test={state,startPlayer,stopPlayer,hlsBufferConfig,slowConnection,bandwidthEstimate};')
    page.evaluate("test.state.server={origin:'https://test.invalid',info:{playbackPolicy:policy}};test.state.user={id:'host',role:'member'};test.state.token='fake';test.startPlayer('vod','movie','Movie','',20)")
    page.wait_for_function("test.state.player?.lease==='original' && !test.state.player.pendingSeek")
    page.evaluate("media.time=47;media.paused=true")
    page.locator('#player-options').click()
    page.locator('#saver-quality').click()
    page.wait_for_function("test.state.player.quality==='360p' && !test.state.player.pendingSeek")
    assert page.evaluate('Math.abs(media.time-47)<.01 && media.paused')
    assert page.evaluate('hls.config.maxBufferLength<=18 && hls.config.maxMaxBufferLength===24 && hls.config.maxBufferSize===4*1048576')
    assert page.evaluate("calls.some(x=>x[0]==='/play'&&x[1].quality==='360p'&&x[1].position===47)")
    page.locator('#player-options').click();page.locator('#saver-quality').click()
    page.wait_for_function("test.state.player.quality==='original' && !test.state.player.pendingSeek")
    page.locator('#player-options').click();page.locator('#saver-480').click()
    page.wait_for_function("test.state.player.quality==='480p' && !test.state.player.pendingSeek")
    assert page.evaluate('Math.abs(media.time-47)<.01 && media.paused')
    page.locator('#player-options').click();page.locator('#saver-480').click()
    page.wait_for_function("test.state.player.quality==='original' && !test.state.player.pendingSeek")
    page.evaluate('test.state.player.policy={...policy,transcoding:false}')
    page.locator('#player-options').click();page.wait_for_function("document.querySelector('#saver-quality').hidden")
    page.evaluate('test.stopPlayer()');page.wait_for_function('!test.state.player')
    page.evaluate("test.state.server.info.playbackPolicy=policy;test.startPlayer('live','channel','Live TV','',0)")
    page.wait_for_function("test.state.player?.lease==='original'")
    page.locator('#player-options').click();page.locator('#stretch-video').click();assert page.locator('#video').evaluate("e=>getComputedStyle(e).objectFit")=='fill';page.locator('#stretch-video').click();assert page.locator('#video').evaluate("e=>getComputedStyle(e).objectFit")=='contain'
    page.locator('#saver-quality').click();page.wait_for_function("test.state.player?.liveResult?.liveMode==='360p'")
    assert page.evaluate("calls.some(x=>x[0]==='/play'&&x[1].liveMode==='360p')")
    page.locator('#player-options').click();page.locator('#saver-quality').click();page.wait_for_function("test.state.player?.liveResult?.liveMode==='direct'")
    assert page.evaluate("calls.some(x=>x[0]==='/play'&&x[1].liveMode==='original')")
    page.evaluate('test.stopPlayer()');page.wait_for_function('!test.state.player');assert not errors,errors
    b.close();print('PASS 360p option, source switch, preserved timestamp and pause, bounded buffering, return to original, disabled control, live quality switching and stretch (mocked HLS).')
