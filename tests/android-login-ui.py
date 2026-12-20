"""Real Chromium DOM, mocked server and Android user agent; not an APK/device test."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
lib=(root/'library.js').read_text().replace('export ','')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for native, tv in [(True,False),(True,True),(False,False)]:
        page=browser.new_page(); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
        page.evaluate('''({native,tv})=>{Object.defineProperty(navigator,'userAgent',{value:'Chromium'+(native?' WatchPartyAndroid/1':'')+(tv?' Android TV':'')});window.mock={url:new URL('https://watch.test/index.html'),calls:[],fail:false,stored:new Map(),saved:new Map(),target:''};const mem=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});mock.session=mem(mock.stored);mock.local=mem(mock.saved);if(native){mock.session.setItem('wp-selected-server','https://old.test');mock.local.setItem('glc-servers',JSON.stringify([{origin:'https://old.test',name:'Old',serverId:'old'}]));}window.fetch=async (u,o)=>{mock.calls.push(u);if(mock.fail)return new Response('{}',{status:503});let data={};if(u.endsWith('/server/info'))data={application:'GLC WatchParty',apiVersion:1,serverId:'test',serverName:'Test',registration:'open'};else if(u.endsWith('/login'))data={token:'member-token',user:{id:'u',username:'member',role:'member'}};else if(u.endsWith('/me'))data={id:'u',username:'member',role:'member'};else if(u.endsWith('/library'))data={items:[],progress:[],favorites:[]};else if(u.endsWith('/channels')||u.endsWith('/rooms'))data=[];return new Response(JSON.stringify(data),{status:200});};}''',{'native':native,'tv':tv})
        page.add_script_tag(content='''(()=>{const location={get protocol(){return mock.url.protocol},get origin(){return mock.url.origin},get pathname(){return mock.url.pathname},get search(){return mock.url.search},set href(v){mock.target=v}};const history={pushState:(_,__,p)=>{mock.url=new URL(p,mock.url)},replaceState:(_,__,p)=>{mock.url=new URL(p,mock.url)}};const sessionStorage=mock.session,localStorage=mock.local;'''+lib+'\n'+source+'\nwindow.test={state,boot};})();')
        page.evaluate('test.boot()');page.locator('#login').wait_for();assert page.locator('#setup').count()==0
        assert page.evaluate('mock.calls[0]')=='https://watch.test/api/v1/server/info'
        assert page.evaluate('test.state.tv')==tv
        page.locator('#switch').click()
        if native:
            assert page.evaluate('mock.target')=='https://watch.test/index.html?wp-native-action=change-server'
            page.evaluate('mock.fail=true; test.boot()');page.locator('#native-retry').wait_for()
            page.evaluate('mock.fail=false');page.locator('#native-retry').click();page.locator('#login').wait_for()
            page.locator('[name=username]').fill('member');page.locator('[name=password]').fill('password');page.locator('#login button').click();page.locator('[data-nav="Home"]').wait_for()
        else:page.locator('#setup').wait_for()
        assert not errors,errors
        page.close()
    browser.close()
print('PASS Chromium: direct native login on selected origin, stale saved server ignored, TV detection, change-server action, failure/retry, sign-in and normal browser setup.')
