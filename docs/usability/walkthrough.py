"""
Scripted usability walkthrough of PlayConnect (Playwright, phone viewport 390x844).

For each task from our scenarios it records the interaction cost: taps, typed
characters and screens visited, and estimates the time an expert user needs with the
Keystroke-Level Model (KLM, Card, Moran & Newell): every tap = mental prep 1.35 s +
pointing 1.1 s + tap 0.2 s; every typed character = 0.28 s.
It also audits touch-target sizes on every screen (WCAG 2.2: 2.5.8 minimum 24 px AA,
2.5.5 recommended 44 px AAA).

Run with the app up (npm run demo, or npm run dev), demo data freshly loaded:
    pip install playwright && python docs/usability/walkthrough.py http://localhost:5173
"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173"
API = BASE.replace("5173", "4000") if "5173" in BASE else BASE
PASSWORD = "playconnect2026"
KLM_TAP, KLM_CHAR = 1.35 + 1.1 + 0.2, 0.28

class Task:
    def __init__(self, page, tid, name):
        self.page, self.tid, self.name = page, tid, name
        self.taps = self.chars = 0
        self.screens = {page.url.split("?")[0].replace(BASE, "") or "/"}
        self.ok = False
    def tap(self, locator):
        locator.first.click(); self.taps += 1; self._seen()
    def type(self, locator, text):
        locator.first.click(); self.taps += 1
        locator.first.fill(text); self.chars += len(text); self._seen()
    def select(self, locator, value=None, label=None):
        if label: locator.first.select_option(label=label)
        else: locator.first.select_option(value)
        self.taps += 2; self._seen()  # open + choose
    def _seen(self):
        self.page.wait_for_timeout(350)
        self.screens.add(self.page.url.split("?")[0].replace(BASE, "") or "/")
    def result(self):
        klm = self.taps * KLM_TAP + self.chars * KLM_CHAR
        return {"task": self.tid, "name": self.name, "completed": self.ok, "taps": self.taps, "typed_chars": self.chars,
                "screens": len(self.screens), "klm_seconds": round(klm, 1)}

def login(page, email):
    req = urllib.request.Request(f"{API}/api/auth/login", method="POST", headers={"content-type": "application/json"},
                                 data=json.dumps({"email": email, "password": PASSWORD}).encode())
    r = json.load(urllib.request.urlopen(req))
    page.goto(BASE + "/login")
    page.evaluate("([t,u]) => { localStorage.setItem('pc.token', t); localStorage.setItem('pc.user', JSON.stringify(u)); }", [r["token"], r["user"]])

def audit_targets(page, screen):
    return page.evaluate("""(screen) => {
      const els = [...document.querySelectorAll('button, a, input, select, textarea, [role=tab]')]
        .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
      const small = els.map(e => { const r = e.getBoundingClientRect(); return { text: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; });
      return { screen, interactive: els.length,
               below24: small.filter(s => s.w < 24 || s.h < 24),
               below44: small.filter(s => s.w < 44 || s.h < 44).length };
    }""", screen)

results, audits = [], []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    login(page, "l.novak@aui.ma")  # Lukas: the newcomer persona

    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    for path in ["/", "/book", "/games", "/inbox", "/profile", "/leaderboard"]:
        page.goto(BASE + path); page.wait_for_timeout(900); audits.append(audit_targets(page, path))

    # T1 profile
    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    t = Task(page, "T1", "Set sports, level and free evenings")
    t.tap(page.get_by_role("link", name="Profile"))
    t.select(page.get_by_label("Padel level"), "INTERMEDIATE")
    t.tap(page.get_by_role("button", name="Save profile"))
    page.wait_for_selector("text=Profile saved"); t.ok = True; results.append(t.result())

    # T2 book a Mixed game tomorrow
    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    t = Task(page, "T2", "Book a court tomorrow as an open (Mixed) game")
    t.tap(page.get_by_role("button", name="Book a court"))
    t.tap(page.locator("button.chip", has_text="Tennis"))
    t.tap(page.locator("button.picker", has_text="Tennis Court 2"))
    t.tap(page.get_by_role("tab", name="Tomorrow"))
    t.tap(page.locator(".slot.FREE"))
    t.tap(page.locator("button.cta"))
    t.tap(page.get_by_role("button", name="Confirm booking"))
    page.wait_for_selector("text=Players"); t.ok = True; results.append(t.result())

    # T3 join an open game
    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    t = Task(page, "T3", "Find an open game and ask to join")
    t.tap(page.get_by_role("link", name="Games"))
    t.tap(page.get_by_role("button", name="Ask to join"))
    page.wait_for_selector("text=Request sent"); t.ok = True; results.append(t.result())

    # T4 smart search
    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    t = Task(page, "T4", "Ask the assistant for padel tomorrow evening and open a free court")
    t.type(page.locator("#q"), "padel tomorrow after 7")
    t.tap(page.get_by_role("button", name="Ask", exact=True))
    page.wait_for_selector("text=Free courts")
    t.tap(page.locator("a.chip.orange"))
    page.wait_for_selector("text=pick a time"); t.ok = True; results.append(t.result())

    # T5 cancel the booking made in T2
    page.goto(BASE + "/"); page.wait_for_selector("text=Book a court")
    t = Task(page, "T5", "Cancel a booking")
    t.tap(page.get_by_role("link", name="Profile"))
    page.once("dialog", lambda d: d.accept())
    t.tap(page.get_by_role("button", name="Cancel"))
    t.taps += 1  # the confirm dialog
    page.wait_for_selector("text=Cancelled. Refund"); t.ok = True; results.append(t.result())

    # T6 staff closes a slot
    desk = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()
    login(desk, "n.amrani@aui.ma")
    desk.goto(BASE + "/staff"); desk.wait_for_selector("text=Close a slot")
    t = Task(desk, "T6", "Staff: close a slot for maintenance")
    t.select(desk.locator("label:has-text('Facility') select"), label="Futsal Court")
    t.select(desk.locator("label:has-text('Hour') select"), label="10:00")
    t.tap(desk.get_by_role("button", name="Close slot"))
    desk.wait_for_selector("text=Slot closed"); t.ok = True; results.append(t.result())
    browser.close()

out = {"generated": time.strftime("%Y-%m-%d %H:%M"), "viewport": "390x844 (phone), staff 1280x800",
       "klm": {"tap_seconds": KLM_TAP, "char_seconds": KLM_CHAR}, "tasks": results, "touch_targets": audits}
json.dump(out, open(__file__.replace("walkthrough.py", "results.json"), "w"), indent=2)
for r in results: print(r)
for a in audits: print(a["screen"], a["interactive"], "below 24px:", len(a["below24"]), "below 44px:", a["below44"])
