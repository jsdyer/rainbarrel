"""Exercise the published subpath and four widths with a local HTTP server."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
import threading
from urllib.parse import urlparse
from urllib.request import build_opener, ProxyHandler
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def garden_checks(page, width):
    plots = page.locator('.garden-plot')
    assert plots.count() == 2
    assert plots.first.locator('.bonus').inner_text() == '+10 full days'
    assert plots.last.locator('.bonus').inner_text() == '+0 full days'
    assert plots.first.locator('.rows strong').all_inner_texts() == ['13/31', '23/31']
    assert plots.last.locator('.rows strong').all_inner_texts() == ['30/31', '30/31']
    assert 'CLIMATE_IDENTIFIER=1102912' in plots.first.locator('.station-link').get_attribute('href')
    assert '2026-12-18' in page.inner_text('#garden-source')
    assert page.locator('.strip:not(.rain-strip) i').count() == 124
    plots.first.locator('.dry-start').click()
    assert page.input_value('#day') == '10'
    page.click('#first-extra')
    assert page.input_value('#day') == page.input_value('#garden-day') == '19'
    assert plots.first.get_attribute('data-flower') == 'enough'
    page.click('#show-one')
    assert plots.first.get_attribute('data-flower') == 'empty'
    assert '0 L used' in plots.first.locator('.today').inner_text()
    shared = page.get_attribute('#garden-link', 'href')
    assert 'view=garden' in shared and 'barrels=1' in shared
    page.locator('#garden-day').press('ArrowLeft')
    assert page.input_value('#day') == '18'
    page.goto(shared)
    page.wait_for_function("document.getElementById('day').value==='19'")
    assert page.get_attribute('#show-one','aria-pressed') == 'true'
    page.click('#play')
    page.wait_for_function("Number(document.getElementById('day').value)>=2")
    page.click('#play')
    assert 'Resume' in page.inner_text('#play')
    page.click('#play')
    page.locator('#garden-day').press('Home')
    assert page.input_value('#day') == '1'
    assert 'Replay' in page.inner_text('#play')
    page.click('#challenge')
    for index in range(5 if width == 390 else 1):
        if index:
            page.click('#another')
        assert page.locator('.strip:not(.rain-strip)').count() == 2
        assert page.is_hidden('#tank-choice')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.inner_text('#score').startswith(f'Round {index+1} of 5')
        page.click('#vote-A')
        assert page.locator('.strip:not(.rain-strip)').count() == 4
        gains = [int(s.split()[0]) for s in page.locator('.bonus').all_inner_texts()]
        assert ('You got it!' in page.inner_text('#verdict')) == (gains[0] > gains[1])
    if width == 390:
        assert 'Final score' in page.inner_text('#verdict')
        page.click('#another')
        assert '0 points' in page.inner_text('#score')
    page.click('#leave')
    assert page.get_attribute('#show-one','aria-pressed') == 'true'
    assert page.input_value('#a') == '1102912' and page.input_value('#b') == '8202251'
    page.click('#reset')
    page.click('#show-two')


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as directory:
        shutil.copytree(ROOT / "dist", Path(directory) / "rainbarrel")
        server = ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=directory))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            url=f"http://127.0.0.1:{server.server_port}/rainbarrel/"
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                for width in (1280, 390, 320, 768):
                    page=browser.new_page(viewport={'width':width,'height':980})
                    errors=[]
                    page.on("pageerror",lambda e:errors.append(str(e)))
                    page.set_default_timeout(30000)
                    if os.environ.get('BRIDGE_LOCAL_HTTP'):
                        # Some sandboxes isolate Chromium's network namespace.
                        opener=build_opener(ProxyHandler({}))
                        def route_local(route):
                            if route.request.url.startswith(url):
                                with opener.open(route.request.url,timeout=5) as r:
                                    route.fulfill(body=r.read(),content_type=r.headers['Content-Type'])
                            else:
                                route.fulfill(status=204)
                        page.route('**/*',route_local)
                    page.goto(url)
                    garden_checks(page, width)
                    page.click('#survey-vote-a')
                    assert '20 percentage points' in page.inner_text('#survey-answer')
                    assert page.locator('#survey-homes-a use[href="#survey-wet"]').count()==26
                    assert page.locator('#survey-homes-b use[href="#survey-wet"]').count()==6
                    page.click('#survey-replay')
                    assert page.input_value('#a')=='3031092' and page.input_value('#b')=='1108395'
                    page.click('#reset')
                    page.select_option('#survey-b','Kelowna, British Columbia')
                    assert 'Unavailable' in page.inner_text('#survey-label-b')
                    assert page.locator('#survey-homes-b use').count()==0
                    page.select_option('#survey-b','Vancouver, British Columbia')
                    page.evaluate("window.scrollTo(0, 0)")
                    page.wait_for_selector('#extraA')
                    assert page.inner_text('#extraA')=='200 L' and page.inner_text('#extraB')=='0 L'
                    assert '28 matched days out of 31' in page.inner_text('#traces')
                    assert 'CLIMATE_IDENTIFIER=1102912' in page.get_attribute('#sourceA','href')
                    assert page.locator('#choices button').count()==15
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.screenshot(path=screenshots/f'{width}.png',full_page=True)
                    for _ in range(5):
                        page.locator('#draw').press('ArrowRight')
                    assert page.inner_text('#extraB')=='47 L'
                    page.click('#wet')
                    assert page.input_value('#day')=='8'
                    assert '512 L arrived' in page.inner_text('#readings')
                    page.click('#next')
                    assert page.input_value('#day')=='9'
                    page.click('#log summary')
                    page.wait_for_selector('#tables tbody tr')
                    assert page.locator('#tables tbody tr').count()==124
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.select_option('#month','2025-06')
                    assert 'No estimate' in page.inner_text('#totals')
                    assert page.locator('#extraB').count()==0
                    assert page.locator('.garden-plot:last-child .gap').is_visible()
                    assert not page.locator('.garden-plot:last-child .garden-scene').is_visible()
                    page.select_option('#b','6158731')
                    assert 'b=6158731' in page.get_attribute('#archive','href')
                    page.click('#reset')
                    assert page.input_value('#draw')=='20'
                    if width==1280:
                        with page.expect_download() as saving:
                            page.click('#save')
                        assert len(saving.value.path().read_text().splitlines())==125
                        page.evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined})")
                        page.click('#copy')
                        shared=page.input_value('#url')
                        assert urlparse(shared).fragment.startswith('a=1102912')
                    page.goto(url+'#a=6158731&b=7025251&month=2026-09&day=7')
                    assert page.input_value('#a')=='6158731'
                    assert page.inner_text('#extraA')=='188 L' and page.inner_text('#extraB')=='176 L'
                    if width in (320, 1280):
                        # Start from each published guide and follow the same link a visitor sees.
                        for slug, gain, station, day in (
                            ('fort-langley-july','200 L','1102912','8'),
                            ('halifax-watering-demand','47 L','8202251','16'),
                            ('vancouver-roof-area','0 L','1108395','22'),
                            ('toronto-overflow','0 L','6158731','16'),
                        ):
                            page.goto(url+'gardens/'+slug+'/')
                            page.locator('.garden-chart summary').click()
                            assert page.locator('.garden-chart tbody tr').count()==31
                            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                            page.screenshot(path=screenshots/f'{slug}-{width}.png')
                            page.locator('.replay a').click()
                            page.wait_for_selector('#extraA')
                            assert page.input_value('#a')==station
                            assert page.inner_text('#extraA')==gain
                            assert page.input_value('#day')==day
                    assert not errors,errors
                    page.close()
                    print('Verified',width,flush=True)
                browser.close()
        finally:
            server.shutdown()


if __name__=="__main__":
    main()
