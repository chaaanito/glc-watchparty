"""Optional browser UI smoke test; requires Python Playwright and Chromium.
Runs the actual server on a temporary local library; does not require npm/HLS.js.
"""
import os, tempfile, subprocess, time, socket, json, urllib.request, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='glc-ui-') as t:
    p=Path(t); (p/'movies').mkdir(); (p/'tv').mkdir()
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=25','-t','5','-c:v','libx264','-g','100',str(p/'movies'/'Browser Demo (2024).mp4')],check=True)
    with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    env={**os.environ,'HOST':'127.0.0.1','PORT':str(port),'DATA_DIR':str(p/'data'),'CACHE_DIR':str(p/'cache'),'MEDIA_MOVIES_PATH':str(p/'movies'),'MEDIA_TV_PATH':str(p/'tv'),'BOOTSTRAP_ADMIN_USER':'admin','BOOTSTRAP_ADMIN_PASSWORD':'browser-test-password','TMDB_API_KEY':'','REGISTRATION_MODE':'open','SCAN_INTERVAL_MINUTES':'0','HLS_PREPACKAGE':'false','PUBLIC_SERVER_URL':''}
    proc=subprocess.Popen(['node','src/server.js'],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(base+'/api/health',timeout=1).close(); break
            except Exception: time.sleep(.1)
        else: raise RuntimeError('Server did not start')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or None,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1280,'height':800}); errors=[]; page.on('pageerror',lambda e:errors.append(str(e))); page.on('dialog',lambda d:d.accept())
            page.goto(base); expect(page.get_by_role('heading',name='Connect to a server')).to_be_visible()
            page.get_by_role('button',name='Use server hosting this page').click(); expect(page.get_by_role('heading',name='Sign in')).to_be_visible()
            page.get_by_label('Username').fill('admin');page.get_by_label('Password').fill('browser-test-password');page.get_by_role('button',name='Sign in').click()
            expect(page.get_by_role('heading',name='Recently added')).to_be_visible();expect(page.get_by_role('heading',name='Browser Demo')).to_be_visible()
            page.get_by_role('button',name='Administration',exact=True).click();expect(page.get_by_role('heading',name='Administration')).to_be_visible();expect(page.get_by_role('heading',name='Import IPTV playlist')).to_be_visible()
            page.get_by_role('button',name='Close dialog').click();page.get_by_role('button',name='Account settings').click();page.get_by_role('button',name='Enable TV mode').click();expect(page.locator('body')).to_have_class('tv');page.get_by_role('button',name='Close dialog').click();page.get_by_role('button',name='Home',exact=True).focus();page.keyboard.press('ArrowRight');expect(page.get_by_role('button',name='Movies',exact=True)).to_be_focused()
            page.get_by_role('button',name='Home',exact=True).click();page.get_by_role('button',name='Explore title').click();expect(page.get_by_role('heading',name='Browser Demo')).to_be_visible();page.get_by_role('button',name='Create watch party').click();page.get_by_role('button',name='Create room').click();expect(page.get_by_role('heading',name='Browser Demo night')).to_be_visible();page.get_by_label('Message').fill('Browser smoke test');page.get_by_role('button',name='Send',exact=True).click();expect(page.get_by_text('Browser smoke test',exact=False)).to_be_visible();page.get_by_role('button',name='Leave room').click();expect(page.get_by_role('heading',name='Watch parties')).to_be_visible()
            assert not errors,errors
            browser.close();print('PASS: server setup, login, library, admin forms, TV directional focus, private room creation, chat and leave')
    finally:
        proc.terminate();proc.wait(timeout=10)
