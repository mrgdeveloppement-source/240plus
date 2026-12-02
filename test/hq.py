"""Twitch différé recompressé (hq480) + agrandisseur WebGL."""
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageStat
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        # capture d'écran fiable du canvas WebGL en mode sans écran
        await pg.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,o){if(t==='webgl')o=Object.assign({},o,{preserveDrawingBuffer:true});return g.call(this,t,o)}")
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto("http://localhost:8081/?server=http://127.0.0.1:8001&testdelay=10&url=https://www.twitch.tv/hqtest")
        await pg.wait_for_function("document.querySelector('video') && document.querySelector('video').currentTime > 2", timeout=90000)
        await pg.wait_for_function("document.querySelector('video').getVideoPlaybackQuality().totalVideoFrames > 30", timeout=30000)
        await pg.wait_for_timeout(500)
        info = await pg.evaluate("""() => { const v=document.querySelector('video'), c=document.querySelector('canvas.upscaled');
          return {vw:v.videoWidth, vh:v.videoHeight, canvas: c ? c.width+'x'+c.height : null, gl: document.getElementById('frame').classList.contains('gl'),
                  sharpOverlay: getComputedStyle(document.querySelector('.sharpen')).display, badges: document.getElementById('badges').innerText.replace(/\\n/g,' | '),
                  ctl: !!document.querySelector('.gl-ctl button'), chip: document.getElementById('dataChip').textContent} }""")
        print(info)
        await pg.locator('#frame').screenshot(path='/tmp/hq_frame.png')
        im = Image.open('/tmp/hq_frame.png').convert('L'); print('image moyenne', round(ImageStat.Stat(im).mean[0], 1), 'écart', round(ImageStat.Stat(im).stddev[0], 1))
        await pg.click('#fsBtn'); await pg.wait_for_timeout(800)
        print('plein écran', await pg.evaluate("({fs:(document.fullscreenElement||{}).id||null, cw: document.querySelector('canvas.upscaled').width})"))
        await pg.click('.fs-exit'); await pg.wait_for_timeout(300)
        await pg.click('.gl-ctl [data-a=play]'); await pg.wait_for_timeout(300)
        print('pause', await pg.evaluate("document.querySelector('video').paused"))
        print('erreurs', errs)
        await b.close()
asyncio.run(main())
