"""Regression for disclosure controls; uses the real frontend and mock directory API."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os

root = Path(__file__).resolve().parents[1] / 'public'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_content('<html><body><div id="app"></div><div id="toast"></div></body></html>')
    page.add_style_tag(content=(root/'tailwind.css').read_text()+'\n'+(root/'style.css').read_text())
    page.evaluate('''()=>{
        const mem=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)}});
        const folder=name=>({name,dir:true,size:0});const file=name=>({name,dir:false,size:100});
        window.entries={'movies:':[folder('Atomic Blonde (2017) [YT S]'),folder('Slow folder'),file('Movie.mkv')],
          'movies:Atomic Blonde (2017) [YT S]':[folder('Nested'),file('Movie.mkv')],
          'movies:Atomic Blonde (2017) [YT S]/Nested':[folder('Deep')],
          'movies:Slow folder':[folder('Loaded child')], 'tv:':[folder('Example Show')], 'anime:':[folder('Example Anime')]};
        window.calls=[];window.slowResolve=null;window.fetch=async(u)=>{const url=new URL(u),r=url.searchParams.get('root'),p=url.searchParams.get('path')||'',k=r+':'+p;calls.push(k);
          if(k==='movies:Slow folder'&&!window.slowDone)await new Promise(resolve=>{window.slowResolve=resolve;});
          return new Response(JSON.stringify({root:r,path:p,writable:true,entries:entries[k]||[]}),{status:200});};
    }''')
    source=(root/'app.js').read_text().split('\n',1)[1].rsplit('boot();',1)[0]
    page.add_script_tag(content=(root/'library.js').read_text().replace('export ','')+'\n'+source+'\nwindow.test={state,navigate};')
    page.evaluate("test.state.server={origin:'https://test.invalid',name:'Test',info:{torrents:false,fileManager:true,animeLibrary:true}};test.state.user={id:'a',username:'Admin',role:'admin'};test.state.token='fake';test.navigate('Downloads')")
    def arrow(r,p=''):
        return page.locator(f'.fm-disclosure[data-root="{r}"][data-path="{p}"]')
    def name(r,p=''):
        return page.locator(f'.fm-folder[data-root="{r}"][data-path="{p}"]')
    def expanded(r,p='',value=True):
        expect(arrow(r,p)).to_have_attribute('aria-expanded',str(value).lower())
    movie='Atomic Blonde (2017) [YT S]'
    expect(name('movies',movie)).to_be_visible()
    expanded('movies');expanded('tv',value=False);expanded('anime',value=False)
    # Root collapse must hide cached children while keeping selected file pane.
    arrow('movies').click();expanded('movies',value=False)
    expect(name('movies',movie)).to_have_count(0)
    expect(page.locator('[data-open="Movie.mkv"]')).to_be_visible()
    expect(name('movies')).to_have_attribute('aria-current','page')
    expect(arrow('movies')).to_be_focused()
    page.locator('#fm-refresh').click();expect(page.locator('#fm-status')).to_contain_text('3 items')
    expanded('movies',value=False);expect(name('movies',movie)).to_have_count(0)
    # Reopen and expand descendants without navigating the file pane.
    arrow('movies').click();expect(name('movies',movie)).to_be_visible()
    arrow('movies',movie).click();expect(name('movies',movie+'/Nested')).to_be_visible()
    arrow('movies',movie+'/Nested').click();expect(name('movies',movie+'/Nested/Deep')).to_be_visible()
    arrow('movies',movie).click();expect(name('movies',movie+'/Nested')).to_have_count(0)
    arrow('movies',movie).click();expect(name('movies',movie+'/Nested/Deep')).to_be_visible()
    assert page.locator('#fm-path').inner_text()=='Movies'
    # A late response may cache children but cannot reopen a collapsed branch.
    arrow('movies','Slow folder').click();page.wait_for_function('!!window.slowResolve')
    expect(page.locator('.fm-tree-loading')).to_be_visible()
    arrow('movies','Slow folder').click();expanded('movies','Slow folder',False)
    page.evaluate('window.slowDone=true;window.slowResolve()')
    page.wait_for_timeout(150)
    expanded('movies','Slow folder',False);expect(name('movies','Slow folder/Loaded child')).to_have_count(0)
    arrow('movies','Slow folder').click();expect(name('movies','Slow folder/Loaded child')).to_be_visible()
    assert page.evaluate("calls.filter(k=>k==='movies:Slow folder').length")==1
    # Other roots independently expand/collapse; keyboard activation works.
    for r,child in [('tv','Example Show'),('anime','Example Anime')]:
        arrow(r).focus();page.keyboard.press('Enter');expect(name(r,child)).to_be_visible()
        arrow(r).focus();page.keyboard.press('Space');expanded(r,value=False);expect(name(r,child)).to_have_count(0)
    # A folder name navigates. Closing its root preserves the selected path.
    name('movies',movie).click();expect(page.locator('#fm-path')).to_contain_text(movie)
    arrow('movies').click();expanded('movies',value=False);expect(name('movies',movie)).to_have_count(0)
    page.locator('#fm-refresh').click();expect(page.locator('#fm-status')).to_contain_text('2 items')
    expanded('movies',value=False);expect(page.locator('#fm-path')).to_contain_text(movie)
    for width,height in [(390,844),(1280,720),(1920,1080)]:
        page.set_viewport_size({'width':width,'height':height})
        arrow('movies').click();expect(name('movies',movie)).to_be_visible()
        arrow('movies').click();expect(name('movies',movie)).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    assert not errors, errors
    browser.close()
    print('PASS file tree: independent root/nested disclosure, focus, cached branches, refresh, delayed response, keyboard, mobile/desktop/TV widths (mock API).')
