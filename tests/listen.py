"""Exercise the real playback clock, including a comparison interrupted by the user."""
import os
from playwright.sync_api import sync_playwright, expect
from smoke import ROOT

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page = browser.new_page(offline=True)
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto((ROOT/'docs/START.html').as_uri())
    for width in (360, 768, 1280):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    for i, start in enumerate((0, 13, 27, 39)):
        page.locator('button[data-start]').nth(i).click()
        page.wait_for_function(
            '''t => {
                const audio = document.querySelector('audio');
                return !audio.paused && audio.currentTime >= t && audio.currentTime < t + 2;
            }''', arg=start, timeout=5000)
    page.locator('a.cta').first.click()
    page.wait_for_url((ROOT/'index.html').as_uri(), wait_until='load')
    for width in (360, 390, 768, 1024, 1280):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    page.click('#guest')
    expect(page.locator('#before')).to_have_attribute('aria-pressed','true')
    assert page.evaluate('current()')>=5.25
    expect(page.locator('#cue')).to_contain_text('Enhanced',timeout=8500)
    expect(page.locator('#play')).to_have_attribute('aria-label','Play', timeout=8500)
    page.click('#room')
    page.click('#after')
    expect(page.locator('#room')).not_to_have_attribute('data-active','true')
    assert page.evaluate('comparison===null')
    page.click('#play')
    assert not errors,errors
    browser.close()
print('PASS  Timed before/after, interruption, layout')
