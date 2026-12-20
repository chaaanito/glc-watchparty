from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1280,'height':800})
 try:
  page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
  page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
  page.evaluate('''() => {const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});window.calls=0;window.fail=false;window.direct=false;window.payloads=[];window.posts=[];window.fetch=async (u,opts)=>{let data={};const path=new URL(u).pathname; if(path.endsWith('/admin/status'))data={workers:0,queued:0,leases:0,packages:0,cacheBytes:0,liveBytes:0,liveFetches:0,media:2,scanning:false,users:[{id:'u2',username:'member',role:'member',status:'active'}],channels:[]};else if(path.endsWith('/admin/metrics'))data={activeUsers:0,streams:[],rooms:0,liveChannels:0,workerLimit:2,outboundBytesPerSec:0,processCpuPct:0,processRss:0,diskFree:1e9,cacheLimit:1e9,cacheHits:0,cacheMisses:0,stagingReserved:0,traffic:[],backups:[],failures:[],audit:[]};else if(path.endsWith('/library'))data={items:[],progress:[],favorites:[]};else if(path.endsWith('/admin/torrents')&&opts.method==='GET'){calls++;if(fail)return new Response(JSON.stringify({error:'Mock RPC unavailable'}),{status:503});data={items:[{hash:'0123456789012345678901234567890123456789',name:'Authorized download',status:4,progress:Math.min(calls*.1,1),size:100000000,download:calls*1000,upload:100,eta:50,error:'',direct:direct,finalizing:direct,location:'Example movie',files:[{index:0,name:'one.mp4',length:100,complete:true},{index:1,name:'two.mp4',length:100,complete:true}]}],imports:[],importEnabled:true,tvImportEnabled:true,tvDirectEnabled:direct,directEnabled:direct,autoScan:true};}else if(opts.method==='POST'){posts.push(path);payloads.push(JSON.parse(opts.body||'{}'));data={};}return new Response(JSON.stringify(data),{status:200});};}''')
  source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
  library=(root/'library.js').read_text().replace('export ','')
  page.add_script_tag(content=library+'\n'+source+'\nwindow.testState=state;window.testNav=navigate;')
  page.evaluate('''() => {testState.server={origin:'https://example.invalid',name:'Test server',info:{torrents:true}};testState.user={id:'u1',username:'admin',role:'admin'};testState.token='fake';testNav('Admin')}''')
  page.get_by_role('heading',name='Administration',exact=True).wait_for()
  assert page.locator('.header').is_visible() and page.locator('#manage-modal').count()==0
  assert page.locator('[data-nav="Admin"]').get_attribute('aria-current')=='page'
  for tab,selector in [('Accounts','[data-admin-section="Accounts"]'),('Library','#match'),('Live TV','#channel'),('Overview','.monitor-grid')]:
   page.locator(f'[data-admin-tab="{tab}"]').click();assert page.locator(selector).is_visible();assert page.locator('[data-admin-section]:visible').count()==1
  page.locator('.nav [data-nav="Downloads"]').click();page.locator('.download-progress').wait_for();assert page.locator('#manage-modal').count()==0
  assert page.locator('.nav [data-nav="Downloads"]').get_attribute('aria-current')=='page'
  field=page.locator('.import-form input[name="title"]');field.fill('My folder');page.locator('.import-form select[name="index"]').select_option('1');field.focus()
  page.wait_for_function('calls>=2',timeout=5000);page.wait_for_function("document.querySelector('.download-progress').getAttribute('aria-valuenow')==='20.0'")
  assert field.input_value()=='My folder' and page.locator('.import-form select[name="index"]').input_value()=='1' and field.evaluate('(el)=>el===document.activeElement')
  page.evaluate('fail=true');page.wait_for_function("document.querySelector('#torrent-summary').textContent==='Connection unavailable'",timeout=5000);assert field.input_value()=='My folder'
  page.evaluate('fail=false');page.wait_for_function("document.querySelector('#torrent-live').textContent.startsWith('Live')",timeout=5000)
  page.evaluate('direct=true');page.wait_for_function("document.querySelector('#torrent-storage').textContent.includes('MOVIES_PATH/.incomplete')",timeout=5000);assert not page.locator('.import-form').is_visible();assert page.locator('[data-field="status"]').text_content()=='Finalizing Movies'
  page.locator('#add-torrent select[name="destination"]').select_option('tv');page.locator('#add-torrent textarea').fill('magnet:?xt=urn:btih:'+'a'*40);page.locator('#add-torrent input[name="authorized"]').check();page.locator('#add-torrent button').click();page.wait_for_function("payloads.some(p=>p.destination==='tv')")
  page.evaluate('direct=false');page.wait_for_function("document.querySelector('#torrent-storage').textContent.includes('Docker volume')",timeout=5000);assert field.input_value()=='My folder'
  page.locator('.import-form select[name="destination"]').select_option('tv');page.locator('.import-form button').click();page.wait_for_function("payloads.some(p=>p.destination==='tv'&&p.title==='My folder')")
  page.locator('[data-command="pause"]').click();page.wait_for_function("posts.some(p=>p.endsWith('/pause'))")
  page.locator('[data-command="remove"]').click();page.get_by_role('dialog',name='Remove download').wait_for();assert page.locator('#torrent-cancel-remove').evaluate('(el)=>el===document.activeElement');page.locator('#torrent-cancel-remove').click();assert page.evaluate("!posts.some(p=>p.endsWith('/remove'))")
  page.locator('[data-command="remove"]').click();page.locator('#torrent-keep-files').click();page.wait_for_function("payloads.some(p=>p.deleteFiles===false)")
  page.locator('[data-command="remove"]').click();page.locator('#torrent-delete-files').click();page.wait_for_function("payloads.some(p=>p.deleteFiles===true)")
  page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth===390')
  page.locator('[data-nav="Admin"]').click();page.get_by_role('heading',name='Administration',exact=True).wait_for();n=page.evaluate('calls');page.wait_for_timeout(2400);assert page.evaluate('calls')==n
  page.evaluate("testState.user.role='member';testNav('Home')");page.locator('[data-nav="Home"][aria-current="page"]').wait_for();assert page.locator('[data-nav="Admin"]').count()==0 and page.locator('.nav [data-nav="Downloads"]').count()==0
  print('PASS in-memory Chromium: independent pages, admin sections, live progress, stable input/selection/focus, failure recovery, action, mobile width, polling stops on navigation, member navigation restrictions.')
 finally:b.close()
