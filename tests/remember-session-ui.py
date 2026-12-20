"""Real Chromium DOM; a new JS runtime and empty tab storage model closing/reopening a browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json
root=Path(__file__).resolve().parents[1]/'public'
source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
lib=(root/'library.js').read_text().replace('export ','')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);errors=[];saved={};gen=0;valid=False;offline=False
 def open_page():
  page=b.new_page(viewport={'width':1280,'height':800});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>');page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text());page.evaluate('''({saved,gen,valid,offline})=>{window.mock={url:new URL('https://watch.test/'),calls:[],local:new Map(Object.entries(saved)),tab:new Map(),gen,valid,offline};const mem=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});mock.localStorage=mem(mock.local);mock.sessionStorage=mem(mock.tab);window.fetch=async(u,o={})=>{const p=new URL(u).pathname.replace('/api/v1','');mock.calls.push(p);let d={},status=200;if(p==='/server/info')d={application:'GLC WatchParty',apiVersion:1,serverId:'test',serverName:'Test',registration:'open',fileManager:true};else if(p==='/login'){mock.gen++;mock.valid=true;d={token:'token-'+mock.gen,user:{id:'a',username:'admin',role:'admin'}};}else if(p==='/me'){status=mock.offline?503:mock.valid&&o.headers.Authorization==='Bearer token-'+mock.gen?200:401;d=status===200?{id:'a',username:'admin',role:'admin'}:{error:'Session unavailable'};}else if(p==='/logout'){mock.valid=false;d={ok:true};}else if(p==='/library')d={items:[],progress:[],favorites:[]};else if(['/channels','/rooms','/profiles','/account/devices'].includes(p))d=[];else if(p==='/account/2fa')d={enabled:false};return new Response(JSON.stringify(d),{status});};}''',{'saved':saved,'gen':gen,'valid':valid,'offline':offline})
  page.add_script_tag(content='''(()=>{const location={get origin(){return mock.url.origin},get protocol(){return mock.url.protocol},get pathname(){return mock.url.pathname},get search(){return mock.url.search}};const history={pushState:(_,__,p)=>mock.url=new URL(p,mock.url),replaceState:(_,__,p)=>mock.url=new URL(p,mock.url)};const localStorage=mock.localStorage,sessionStorage=mock.sessionStorage;'''+lib+'\n'+source+'\nwindow.test={state,boot,settings};})();');page.evaluate('test.boot()');return page
 def close_page(page):
  global saved,gen,valid
  saved=page.evaluate('Object.fromEntries(mock.local)');gen=page.evaluate('mock.gen');valid=page.evaluate('mock.valid');page.close()
 def signin(page,remember=True):
  page.locator('#login').wait_for();page.locator('[name=username]').fill('admin');page.locator('[name=password]').fill('fixture-password');page.locator('[name=remember]').set_checked(remember);page.locator('#login .primary').click();page.locator('[data-nav="Home"][aria-current="page"]').wait_for()
 key='glc-session:https://watch.test:test'
 page=open_page();page.locator('#setup').wait_for();page.locator('#current').click();signin(page);assert page.evaluate('(k)=>mock.local.get(k)',key)=='token-1';assert page.evaluate('(k)=>mock.tab.has(k)',key)==False;close_page(page)
 page=open_page();page.locator('[data-nav="Home"]').wait_for();assert '/login' not in page.evaluate('mock.calls');assert page.locator('#setup').count()==0
 page.evaluate('test.settings()');page.locator('#change').click();page.locator('#setup').wait_for();assert page.locator('[name=host]').input_value()=='watch.test';page.locator('[name=name]').fill('Living room');page.locator('#setup .primary').click();page.locator('[data-nav="Home"]').wait_for();assert page.evaluate("JSON.parse(mock.local.get('glc-servers'))[0].name")=='Living room';close_page(page)
 offline=True;page=open_page();page.locator('#native-retry').wait_for();assert page.evaluate('(k)=>mock.local.get(k)',key)=='token-1';page.evaluate('mock.offline=false');page.locator('#native-retry').click();page.locator('[data-nav="Home"]').wait_for();assert '/login' not in page.evaluate('mock.calls');offline=False
 page.evaluate('test.settings()');page.locator('#logout').click();page.locator('#login').wait_for();assert not page.evaluate('(k)=>mock.local.has(k)',key);assert '/logout' in page.evaluate('mock.calls');close_page(page)
 page=open_page();page.locator('#login').wait_for();assert page.locator('#setup').count()==0;signin(page,False);assert not page.evaluate('(k)=>mock.local.has(k)',key);assert page.evaluate('(k)=>mock.tab.get(k)',key)=='token-2';close_page(page)
 page=open_page();page.locator('#login').wait_for();signin(page);close_page(page);valid=False
 page=open_page();page.locator('#login').wait_for();assert page.locator('#setup').count()==0;assert not page.evaluate('(k)=>mock.local.has(k)',key);close_page(page);assert not errors,errors;b.close()
print('PASS Chromium: new runtime with empty tab storage, one-time server setup, remembered sign-in, edit server, transient failure retention, logout, tab-only opt-out and revoked-token cleanup.')
