"""Coupure réseau simulée (tunnel) pendant un live Twitch en différé."""
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        await pg.goto("http://localhost:8081/?server=http://127.0.0.1:8001&testdelay=40&url=https://www.twitch.tv/tunnelchan")
        await pg.wait_for_function("document.querySelector('video') && document.querySelector('video').currentTime > 1", timeout=90000)
        await pg.wait_for_timeout(8000)
        state = lambda: pg.evaluate("({t: +document.querySelector('video').currentTime.toFixed(1), res: document.getElementById('reserveTxt').textContent})")
        print("avant tunnel", await state())
        cut = True
        async def route(r):
            if cut: await r.abort()
            else: await r.continue_()
        await pg.route("http://127.0.0.1:8001/**", route)
        for i in range(10):
            await pg.wait_for_timeout(2000); print(f"tunnel {2*i+2:>2}s", await state())
        cut = False
        for i in range(4):
            await pg.wait_for_timeout(3000); print("réseau revenu", await state())
        await b.close()
asyncio.run(main())
