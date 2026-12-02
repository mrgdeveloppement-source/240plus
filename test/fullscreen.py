import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://localhost:8081/?server=http://127.0.0.1:8001&testdelay=6&url=https://www.twitch.tv/fschan")
        await pg.wait_for_function("document.querySelector('video') && document.querySelector('video').currentTime > 1", timeout=90000)
        await pg.click("#fsBtn"); await pg.wait_for_timeout(800)
        st = await pg.evaluate("""() => { const f=document.getElementById('frame'), r=f.getBoundingClientRect();
          return {fs:(document.fullscreenElement||{}).id||null, pseudo:f.classList.contains('pseudo-fs'), w:r.width, h:r.height,
                  sharpen:getComputedStyle(f.querySelector('.sharpen')).display, exit:getComputedStyle(f.querySelector('.fs-exit')).display,
                  nofs: document.querySelector('video').getAttribute('controlsList')} }""")
        print("plein écran :", st)
        await pg.screenshot(path="/tmp/fs.png")
        await pg.click(".fs-exit"); await pg.wait_for_timeout(500)
        print("sortie :", await pg.evaluate("({fs:(document.fullscreenElement||{}).id||null, pseudo:document.getElementById('frame').classList.contains('pseudo-fs'), h:document.getElementById('frame').getBoundingClientRect().height})"))
        print("erreurs :", errs)
        await b.close()
asyncio.run(main())
