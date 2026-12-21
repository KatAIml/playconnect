"""Captures PlayConnect screens (local dev server) for the demo video."""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173"
OUT = sys.argv[1]

def token(email):
    req = urllib.request.Request("http://localhost:4000/api/auth/login", method="POST",
        data=json.dumps({"email": email, "password": "playconnect2026"}).encode(), headers={"content-type": "application/json"})
    return json.load(urllib.request.urlopen(req))

def login(page, email):
    r = token(email)
    page.goto(BASE + "/login")
    page.evaluate("([t,u]) => { localStorage.setItem('pc.token', t); localStorage.setItem('pc.user', JSON.stringify(u)); }", [r["token"], r["user"]])
    return r["user"]

def shot(page, name, full=False):
    page.wait_for_timeout(900)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)
    print("shot", name)

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    phone = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = phone.new_page()
    login(page, "s.benali@aui.ma")

    page.goto(BASE + "/"); page.wait_for_selector("text=Up next")
    shot(page, "01_home")
    shot(page, "01_home_full", full=True)

    page.fill("#q", "padel tomorrow after 7, intermediate"); page.get_by_role("button", name="Ask", exact=True).click()
    page.wait_for_selector("text=Smart search understood")
    page.locator(".ai-box").scroll_into_view_if_needed(); page.evaluate("window.scrollBy(0, -80)")
    shot(page, "02_ai")

    page.goto(BASE + "/book"); page.wait_for_selector("text=Sport and place")
    page.click("button.chip:has-text('Padel')"); shot(page, "03_book1")
    page.click("text=Padel Court"); page.wait_for_selector(".slot")
    page.click("button.chip:has-text('Tomorrow')"); page.wait_for_timeout(600)
    free = page.locator(".slot.FREE").filter(has_text="22:00")
    (free if free.count() else page.locator(".slot.FREE").last).click()
    shot(page, "04_book2")
    page.click("button.cta"); page.wait_for_selector("text=Confirm booking")
    page.click("text=Newcomers welcome"); shot(page, "05_book3")

    page.goto(BASE + "/games"); page.wait_for_selector(".game"); shot(page, "06_board")
    page.click("button[role=tab]:has-text('Meet people')"); page.wait_for_timeout(800); shot(page, "07_social")
    page.click("button[role=tab]:has-text('Ranked')"); page.wait_for_timeout(800); shot(page, "08_ranked")

    # Sara's own game: suggestions
    bookings = page.evaluate("fetch('/api/me/bookings',{headers:{authorization:'Bearer '+localStorage.getItem('pc.token')}}).then(r=>r.json())")
    mine = [x for x in bookings if x["isHost"] and x["status"] == "CONFIRMED" and x["game"]]
    page.goto(f"{BASE}/games/{mine[0]['game']['id']}"); page.wait_for_selector("text=Fill your game")
    page.click("text=Suggest players"); page.wait_for_selector("text=Invite")
    page.locator("text=Fill your game").scroll_into_view_if_needed(); page.evaluate("window.scrollBy(0, -20)")
    shot(page, "09_suggest")

    page.goto(BASE + "/leaderboard"); page.wait_for_selector(".lb-row, .rank"); shot(page, "10_leaderboard")
    page.goto(BASE + "/inbox"); page.wait_for_timeout(1200); shot(page, "11_inbox")

    # login screen
    lp = phone.new_page(); lp.goto(BASE + "/login"); lp.wait_for_selector("text=Sign in"); 
    lp.evaluate("localStorage.clear()"); lp.reload(); lp.wait_for_selector("text=Sign in"); shot(lp, "00_login")

    desk = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)
    d = desk.new_page()
    login(d, "n.amrani@aui.ma")
    d.goto(BASE + "/staff"); d.wait_for_selector("text=Average fill"); shot(d, "12_staff")
    b.close()
