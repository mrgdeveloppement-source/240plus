import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops, ImageStat
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--site-per-process"]); pg=await b.new_page(viewport={'width':390,'height':844})
        await pg.goto('http://127.0.0.1:8080/')
        await pg.evaluate("""()=>{document.getElementById('v-home').hidden=true;document.getElementById('v-player').hidden=false;
          document.getElementById('frame').innerHTML='<iframe src="http://localhost:8099/inner.html"></iframe>';}""")
        await pg.wait_for_timeout(1500)
        f=pg.locator('#frame'); await f.screenshot(path='/tmp/f_on.png')
        await pg.evaluate("document.getElementById('frame').classList.remove('sharp')")
        await pg.wait_for_timeout(300); await f.screenshot(path='/tmp/f_off.png')
        a,c=Image.open('/tmp/f_on.png').convert('L'),Image.open('/tmp/f_off.png').convert('L')
        print('diff moyenne',ImageStat.Stat(ImageChops.difference(a,c)).mean, 'oopif frames', len(pg.frames))
        await b.close()
asyncio.run(m())
