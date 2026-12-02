"""Test de bout en bout : appli web + relais Twitch (faux live avec pubs)."""
import asyncio
import json
from playwright.async_api import async_playwright

APP = "http://localhost:8081/"
RELAY = "http://127.0.0.1:8001"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(APP)
        # 1) Reconnaissance des liens
        cases = ["https://youtu.be/dQw4w9WgXcQ?t=42", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x",
                 "https://m.youtube.com/live/abcdefghijk", "Regarde ça https://youtube.com/shorts/abcdefghijk !",
                 "https://www.twitch.tv/Zerator", "twitch.tv/videos/123456", "https://example.com/x", "youtu.be/abcdefghijk"]
        for c in cases:
            print("lien", c[:45].ljust(45), json.dumps(await pg.evaluate("t => window.p240.parseLink(t)", c)))
        await pg.screenshot(path="/tmp/home.png", full_page=True)

        # 2) Twitch en différé via le relais
        await pg.goto(APP + f"?server={RELAY}&testdelay=16&url=https://www.twitch.tv/testchan")
        await pg.wait_for_timeout(3000)
        print("prépa :", await pg.inner_text("#prepTxt"))
        await pg.wait_for_function("document.querySelector('video') && document.querySelector('video').currentTime > 2", timeout=60000)
        print("lecture démarrée")
        await pg.screenshot(path="/tmp/player.png", full_page=True)
        await pg.evaluate("document.getElementById('autoAd').checked=true; document.getElementById('autoAd').dispatchEvent(new Event('change'))")
        seen_ad = False
        for i in range(45):
            await pg.wait_for_timeout(2000)
            ad_visible = await pg.evaluate("!document.getElementById('adBar').hidden")
            rate = await pg.evaluate("document.querySelector('video').playbackRate")
            if ad_visible and not seen_ad:
                seen_ad = True
                print(f"pub détectée à t+{2*i}s, vitesse={rate}")
                await pg.screenshot(path="/tmp/ad.png", full_page=True)
            if seen_ad and not ad_visible:
                print(f"fin de pub, vitesse={rate}")
                break
        info = await pg.evaluate("""({t: document.querySelector('video').currentTime, reserve: document.getElementById('reserveTxt').textContent,
            chip: document.getElementById('dataChip').textContent, session: document.getElementById('sessionTxt').textContent,
            used: window.p240.state().used})""")
        print("état :", info)
        print("erreurs JS :", errs)
        await b.close()

asyncio.run(main())
