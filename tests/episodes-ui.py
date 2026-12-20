"""In-memory Chromium: series browsing and episode navigation with mock media/API."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(5000);page.on("pageerror",lambda e:print("PAGE ERROR",e,flush=True))
    page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
    page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
    page.evaluate('''()=>{const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.media={time:20,paused:true,ready:4};window.policy={transcoding:true,liveTranscoding:true,adaptiveBuffer:true,bandwidthDetection:true,smartPrefetch:true,bufferMin:15,bufferMax:120,bufferMB:64,backBuffer:30,heartbeat:10,roomBufferSync:'host',roomBufferGrace:0,roomResumeCountdown:1,networkArtwork:true,lazyArtwork:true};window.r={id:'r',name:'Party',owner:'host',role:'host',mediaType:'vod',mediaId:'movie',position:20,playing:true,anchor:Date.now(),revision:1,bufferPolicy:'host',buffering:false,members:[],messages:[]};window.calls=[];const episodes=[{id:'ep1',season:1,episode:1,title:'Show S01E01',metadata:{episodeTitle:'Pilot'}},{id:'ep3',season:1,episode:3,title:'Show S01E03',metadata:{episodeTitle:'Third'}},{id:'ep10',season:1,episode:10,title:'Show S01E10',metadata:{episodeTitle:'Tenth'}},{id:'ep21',season:2,episode:1,title:'Show S02E01',metadata:{episodeTitle:'New season'}}];window.items=episodes.map((e,i)=>({...e,kind:'episode',series:'Show',episodes,prev:episodes[i-1]||null,next:episodes[i+1]||null,streams:{video:[],audio:[],subtitles:[]},subtitles:[],trackStatus:'ready'}));items.push({id:'movie',kind:'movie',title:'Movie',metadata:{},streams:{video:[],audio:[],subtitles:[]}});
    const proto=HTMLMediaElement.prototype;for(const [key,get,set] of [['currentTime',()=>media.time,x=>{media.time=x;}],['duration',()=>100],['paused',()=>media.paused],['readyState',()=>media.ready],['seekable',()=>({length:1,start:()=>0,end:()=>100})],['src',()=>'',()=>{}]])Object.defineProperty(proto,key,{configurable:true,get,set});proto.canPlayType=()=>'';proto.load=()=>{};proto.play=function(){media.paused=false;this.dispatchEvent(new Event('play'));return Promise.resolve();};proto.pause=function(){media.paused=true;this.dispatchEvent(new Event('pause'));};window.Hls=class{static Events={LEVEL_UPDATED:'level',ERROR:'error',FRAG_LOADED:'frag'};static isSupported(){return true;}constructor(cfg){this.config=cfg;this.handlers={};window.hls=this;}loadSource(){}attachMedia(){}on(n,fn){this.handlers[n]=fn;}destroy(){}};
    window.fetch=async(u,o={})=>{let p=new URL(u).pathname.replace('/api/v1',''),body=o.body?JSON.parse(o.body):{};calls.push([p,body]);let data={};if(p==='/library'){data={items:items,progress:[],favorites:[]};}else if(p.startsWith('/media/')&&!p.endsWith('/progress')&&!p.endsWith('/tracks')){data=items.find(m=>m.id===p.split('/')[2])||{};}else if(p==='/play'){const saver=body.quality==='360p'||body.liveMode==='360p';data={url:'https://test.invalid/stream/'+(saver?'saver':'original')+'/index.m3u8',lease:body.id+(saver?'saver':'original'),packageKey:saver?'s':'k',quality:saver?'360p':'original',...(body.type==='live'?{liveMode:saver?'360p':'direct',protocol:'hls'}:{}),duration:100,offset:0,buffered:100,complete:true,bitrate:saver?500000:4e6,policy};}else if(p==='/rooms/r/control'){r={...r,playing:body.action==='play',position:100,revision:r.revision+1,anchor:Date.now()};data=r;}else if(p==='/rooms/r/episode'){r={...r,mediaId:body.mediaId,mediaKind:items.find(x=>x.id===body.mediaId).kind,mediaName:items.find(x=>x.id===body.mediaId).title,position:0,playing:false,buffering:true,episodeTransition:true,revision:r.revision+1,anchor:Date.now()};data=r;}else if(p==='/rooms/r/buffer'){if(body.action==='waiting'){r={...r,position:body.position,playing:false,buffering:true,revision:r.revision+1,anchor:Date.now()};}else{r={...r,playing:true,buffering:false,episodeTransition:false,revision:r.revision+1,anchor:Date.now()+1000};}data=r;}else if(p==='/rooms/r')data=r;else if(p==='/play/heartbeat')data={ok:true,policy};else if(p==='/rooms/r/events')return new Response('',{status:200});return new Response(JSON.stringify({...data,serverNow:Date.now()}),{status:200});};}''')
    source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0];lib=(root/'library.js').read_text().replace('export ','')
    page.add_script_tag(content=lib+'\n'+source+'\nwindow.test={state,startPlayer,stopPlayer,details,navigate,setInterfaceMode};')
    page.evaluate("test.state.server={origin:'https://test.invalid',info:{playbackPolicy:policy}};test.state.user={id:'host',username:'Host',role:'member'};test.state.token='fake';test.navigate('Series')")
    page.locator('#media-grid .card').wait_for();assert page.locator('#media-grid .card').count()==1
    assert '4 episodes' in page.locator('#media-grid .card').inner_text()
    page.locator('#search').fill('Third');assert '4 episodes' in page.locator('#media-grid .card').inner_text()
    page.locator('#media-grid .card').click();page.locator('#detail-episodes').wait_for();assert page.locator('#detail-episodes [data-episode]:visible').count()==3
    page.locator('#detail-episodes .episode-season').select_option('2');assert page.locator('#detail-episodes [data-episode]:visible').count()==1
    page.locator('#detail-episodes [data-episode="ep21"]').click();page.wait_for_function("document.querySelector('#detail-episodes [aria-current=true]')?.dataset.episode==='ep21'")
    page.locator('#play').click();page.wait_for_function("test.state.player?.lease==='ep21original'&&!test.state.player.pendingSeek")
    assert page.locator('#episode-next').is_disabled();assert page.locator('#episode-prev').is_enabled()
    page.locator('#episode-prev').click();page.wait_for_function("test.state.player?.lease==='ep10original'&&!test.state.player.pendingSeek")
    page.locator('#episode-open').click();assert page.locator('#episode-dialog').is_visible();assert page.locator('#player-episodes [data-episode]:visible').count()==3
    assert page.locator('#player-episodes [aria-current=true]').get_attribute('data-episode')=='ep10'
    page.locator('#player-episodes [data-episode=ep1]').click();page.wait_for_function("test.state.player?.lease==='ep1original'&&!test.state.player.pendingSeek")
    assert page.locator('#episode-prev').is_disabled();page.locator('#episode-next').click();page.wait_for_function("test.state.player?.lease==='ep3original'&&!test.state.player.pendingSeek")
    # automatic next skips absent episodes and releases old streams
    page.evaluate("media.time=100;document.querySelector('video').dispatchEvent(new Event('ended'))");page.wait_for_function("test.state.player?.lease==='ep10original'&&!test.state.player.pendingSeek")
    assert page.evaluate("calls.some(c=>c[0]==='/play/release'&&c[1].lease==='ep3original')")
    for w,h in [(390,844),(1920,1080)]:
        page.set_viewport_size({'width':w,'height':h});page.evaluate("test.setInterfaceMode('tv')" if w>1000 else "test.setInterfaceMode('pc')")
        page.locator('#episode-open').click();assert page.locator('#episode-dialog').is_visible();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.keyboard.press('Escape');assert page.locator('#episode-dialog').is_hidden();assert page.evaluate("test.state.player?.id==='ep10'")
    page.evaluate("r={...r,mediaId:'ep1',mediaKind:'episode',invite:'ABCDEF',messages:[{id:1,userId:'other',username:'Viewer',body:'Keep this',created:Date.now()}]};test.startPlayer('vod','ep1','Show','',0,r,{episodeInfo:items[0],next:items[0].next})");page.wait_for_function("test.state.player?.lease==='ep1original'");assert page.locator('#episode-open').is_visible()
    page.locator('#chat-toggle').click();page.locator('#sidebar-message').fill('draft')
    page.evaluate("media.time=100;document.querySelector('video').dispatchEvent(new Event('ended'))");page.wait_for_function('!r.playing');assert page.evaluate("test.state.player.id==='ep1'")
    page.locator('#episode-next').click()
    page.wait_for_function("test.state.player?.lease==='ep3original'&&!test.state.player.pendingSeek")
    assert page.locator('#sidebar-message').input_value()=='draft';assert 'Keep this' in page.locator('#sidebar-messages').inner_text()
    page.wait_for_function('r.playing&&!r.buffering');page.wait_for_function('!media.paused')
    assert page.evaluate("calls.some(c=>c[0]==='/rooms/r/episode'&&c[1].mediaId==='ep3')")
    assert page.evaluate("calls.some(c=>c[0]==='/play'&&c[1].roomId==='r'&&c[1].id==='ep3')")
    page.locator('#episode-open').click();page.locator('#room-auto-next').check();page.keyboard.press('Escape')
    page.evaluate("media.time=100;document.querySelector('video').dispatchEvent(new Event('ended'))")
    page.wait_for_function("test.state.player?.id==='ep10'&&test.state.player.lease")
    page.evaluate("r={...r,role:'member',mediaKind:'anime',mediaId:'ep10',revision:r.revision+1};test.state.user={id:'guest',role:'guest'};test.startPlayer('vod','ep10','Anime','',0,r,{episodeInfo:{kind:'anime'}})")
    page.wait_for_function("test.state.player?.lease==='ep10original'&&test.state.user.role==='guest'");assert page.locator('#episode-open').count()==0
    page.evaluate("r={...r,mediaId:'ep21',mediaKind:'anime',playing:false,buffering:true,episodeTransition:true,revision:r.revision+1}")
    page.wait_for_function("test.state.player?.id==='ep21'&&test.state.player.lease");assert page.locator('#episode-open').count()==0
    assert page.evaluate("!calls.some(c=>c[0]==='/rooms/r/episode'&&c[1].mediaId==='ep21')")
    page.evaluate("test.state.user={id:'host',role:'member'};test.startPlayer('vod','movie','Movie','',0,null,{episodeInfo:items[4]})");page.wait_for_function("test.state.player?.lease==='movieoriginal'");assert page.locator('#episode-open').count()==0
    assert not errors,errors
    b.close();print('PASS Series grouping/search, season browsing, previous/next, auto-next, synchronized room switching and guest following, mobile/TV dialog layout (mock media/API).')
