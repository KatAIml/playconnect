import json, sys, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://localhost:5173"; OUT=sys.argv[1]
r=json.load(urllib.request.urlopen(urllib.request.Request("http://localhost:4000/api/auth/login",method="POST",data=json.dumps({"email":"s.benali@aui.ma","password":"playconnect2026"}).encode(),headers={"content-type":"application/json"})))
with sync_playwright() as p:
    b=p.chromium.launch(channel="msedge",headless=True)
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True)
    page=c.new_page(); page.goto(BASE+"/login")
    page.evaluate("([t,u])=>{localStorage.setItem('pc.token',t);localStorage.setItem('pc.user',JSON.stringify(u))}",[r["token"],r["user"]])
    bk=page.evaluate("fetch('/api/me/bookings',{headers:{authorization:'Bearer '+localStorage.getItem('pc.token')}}).then(r=>r.json())")
    g=[x for x in bk if x["isHost"] and x["status"]=="CONFIRMED" and x["game"]][0]["game"]["id"]
    page.goto(f"{BASE}/games/{g}"); page.wait_for_selector("text=Fill your game")
    page.click("text=Suggest players"); page.wait_for_selector("text=Invite"); page.wait_for_timeout(800)
    page.screenshot(path=f"{OUT}/09_suggest_full.png", full_page=True)
    page.goto(BASE+"/games"); page.wait_for_selector(".game"); page.wait_for_timeout(800)
    page.screenshot(path=f"{OUT}/06_board_full.png", full_page=True)
    b.close(); print("ok")
