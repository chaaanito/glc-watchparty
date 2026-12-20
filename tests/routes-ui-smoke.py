"""Chromium navigation with intercepted HTTP; no live server or media required."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
import os,json
root=Path(__file__).resolve().parents[1]/'public'
origin='https://watchparty.test'
info={'application':'GLC WatchParty','apiVersion':1,'serverId':'test','serverName':'Test','registration':'open','torrents':True,'timelineThumbnails':False}
admin={'id':'admin','username':'admin','role':'admin'}
guest={'id':'guest','username':'Guest-123','role':'guest'}
room={'id':'room1','name':'Friday','mediaType':'vod','mediaId':'m1','mediaName':'Movie','role':'member','members':[{'id':'guest','username':'Guest-123','role':'member'}],'messages':[],'position':0,'playing':False,'anchor':0,'revision':0,'serverNow':0}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(service_workers='block',permissions=['clipboard-read','clipboard-write']);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def handle(route):
  req=route.request; p=urlparse(req.url).path
  if p.startswith('/api/v1/'):
   a=p[len('/api/v1'):];token=req.headers.get('authorization','');data={};status=200
   if a=='/server/info':data=info
   elif a=='/me':data=guest if token=='Bearer guest-token' else admin
   elif a=='/library':data={'items':[],'progress':[],'favorites':[]}
   elif a=='/channels':data=[]
   elif a=='/rooms':data=[{'id':'room1','name':'Friday','visibility':'private','members':1,'invite':'ABC234'}]
   elif a=='/rooms/guest':assert req.post_data_json['invite']=='ABC234';data={'token':'guest-token','user':guest,'room':room};status=201
   elif a=='/rooms/room1':data=room
   elif a.endswith('/events'):status=503
   elif a=='/play':status=202;data={'status':'packaging'}
   elif a=='/admin/status':data={'users':[],'channels':[],'media':0,'cacheBytes':0,'liveBytes':0,'workers':0,'queued':0,'leases':0,'packages':0,'liveFetches':0}
   elif a=='/admin/metrics':data={'activeUsers':0,'streams':[],'rooms':0,'liveChannels':0,'workerLimit':2,'diskFree':1e9,'cacheLimit':1e9,'traffic':[],'backups':[],'failures':[],'audit':[]}
   route.fulfill(status=status,json=data);return
  if p in ['/app.js','/library.js','/style.css','/tailwind.css']:
   route.fulfill(status=200,content_type='application/javascript' if p.endswith('.js') else 'text/css',body=(root/p[1:]).read_text());return
  if req.resource_type=='document':route.fulfill(status=200,content_type='text/html',body=(root/'index.html').read_text());return
  route.fulfill(status=404,body='')
 ctx.route(origin+'/**',handle)
 page.goto(origin+'/movies');page.locator('#login').wait_for()
 page.evaluate('''() => {sessionStorage.setItem('glc-session:https://watchparty.test:test','admin-token');}''');page.reload();page.locator('[data-nav="Movies"][aria-current="page"]').wait_for()
 page.locator('[data-nav="Series"]').click();page.wait_for_url('**/series');page.reload();page.locator('[data-nav="Series"][aria-current="page"]').wait_for()
 page.go_back();page.wait_for_url('**/movies');page.locator('[data-nav="Movies"][aria-current="page"]').wait_for()
 page.locator('[data-nav="Admin"]').click();page.locator('[data-admin-tab="Accounts"]').click();page.wait_for_url('**/admin?tab=Accounts');page.reload();page.locator('[data-admin-section="Accounts"]:visible').wait_for()
 page.locator('[data-nav="Watch Parties"]').click();page.locator('[data-copy-invite="ABC234"]').click();assert page.evaluate('navigator.clipboard.readText()')==origin+'/join/ABC234'
 g=b.new_context(service_workers='block');g.route(origin+'/**',handle);q=g.new_page();q.on('pageerror',lambda e:errors.append(str(e)));q.goto(origin+'/join/ABC234');q.locator('#guest-join').wait_for();assert q.locator('[name=invite]').input_value()=='ABC234';q.locator('#guest-join button').click();q.wait_for_url('**/room/room1');q.locator('#room-open').wait_for();assert q.locator('#toggle').is_disabled();q.reload();q.locator('#room-open').wait_for();assert q.url.endswith('/room/room1');q.locator('#room-open').click();q.locator('#leave').click();q.wait_for_url('**/join');q.locator('#guest-join').wait_for();assert not errors,errors
 print('PASS Chromium mocked HTTP navigation: refresh on movies, series, admin tab and guest room; history Back; copy invite link; anonymous join and leave.')
 b.close()
