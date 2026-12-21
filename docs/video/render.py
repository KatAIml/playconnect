"""PlayConnect demo + pitch film: smooth, animated, narrated. 1920x1080 @ 30 fps.

python render.py <video_dir> <out.mp4> [--preview SECONDS_STEP]
"""
import json, math, os, subprocess, sys, wave
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg

V = sys.argv[1]
OUT = sys.argv[2]
PREVIEW = "--preview" in sys.argv
W, H, FPS = 1920, 1080, 30
FF = imageio_ffmpeg.get_ffmpeg_exe()
SHOTS = f"{V}/shots"
SR = 44100

# ---------------------------------------------------------------- helpers
FONT_B = "C:/Windows/Fonts/segoeuib.ttf"
FONT_SB = "C:/Windows/Fonts/seguisb.ttf" if os.path.exists("C:/Windows/Fonts/seguisb.ttf") else FONT_B
FONT_R = "C:/Windows/Fonts/segoeui.ttf"
FONT_M = "C:/Windows/Fonts/consola.ttf"
WHITE = (255, 255, 255)
ORANGE = (245, 158, 44)
GREEN = (11, 59, 44)
MINT = (185, 211, 199)

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def ease(x): x = clamp(x); return 4 * x * x * x if x < .5 else 1 - (-2 * x + 2) ** 3 / 2
def ease_out(x): x = clamp(x); return 1 - (1 - x) ** 3
def ease_back(x):
    x = clamp(x); c1 = 1.4; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
def lerp(a, b, x): return a + (b - a) * x
def seg(t, a, b): return clamp((t - a) / (b - a)) if b > a else float(t >= a)

_cache = {}
def font(path, size):
    k = (path, size)
    if k not in _cache: _cache[k] = ImageFont.truetype(path, size)
    return _cache[k]

def text_img(text, size, color=WHITE, path=FONT_B, spacing=0):
    k = ("t", text, size, color, path)
    if k in _cache: return _cache[k]
    f = font(path, size)
    box = f.getbbox(text)
    w, h = box[2] - box[0] + 8, int(size * 1.35)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((4 - box[0], int(size * .12)), text, font=f, fill=color + (255,))
    arr = np.array(im)
    _cache[k] = arr
    return arr

def rounded_rgba(w, h, r, fill, outline=None, width=0):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=fill, outline=outline, width=width)
    return im

def paste(frame, rgba, x, y, alpha=1.0):
    """Alpha-blend an RGBA (RGB order) image into a BGR frame at top-left (x, y)."""
    if alpha <= 0.002: return
    h, w = rgba.shape[:2]
    x, y = int(round(x)), int(round(y))
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1: return
    src = rgba[y0 - y:y1 - y, x0 - x:x1 - x]
    a = src[..., 3:4].astype(np.float32) * (alpha / 255.0)
    roi = frame[y0:y1, x0:x1].astype(np.float32)
    rgb = src[..., 2::-1].astype(np.float32)  # RGB -> BGR
    frame[y0:y1, x0:x1] = (roi * (1 - a) + rgb * a).astype(np.uint8)

def paste_c(frame, rgba, cx, cy, alpha=1.0, scale=1.0):
    if scale != 1.0:
        rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)
    h, w = rgba.shape[:2]
    paste(frame, rgba, cx - w / 2, cy - h / 2, alpha)

# ---------------------------------------------------------------- background
def make_bg_small():
    w, h = 480, 270
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w * .35) / w) ** 2 + ((yy - h * .2) / h) ** 2)
    base = np.clip(1 - d * 1.25, 0, 1)[..., None]
    dark = np.array([22, 32, 6], np.float32)   # BGR of #062016
    light = np.array([70, 105, 22], np.float32)  # BGR of #16693f-ish
    return dark + (light - dark) * base

BG_SMALL = make_bg_small()
_yy, _xx = np.mgrid[0:270, 0:480].astype(np.float32)

def background(t):
    cx = 480 * (.65 + .18 * math.sin(t * .17)); cy = 270 * (.75 + .15 * math.cos(t * .13))
    blob = np.exp(-(((_xx - cx) / 170) ** 2 + ((_yy - cy) / 120) ** 2))[..., None]
    img = BG_SMALL + blob * np.array([30, 52, 14], np.float32)
    # vignette
    v = 1 - 0.45 * (((_xx - 240) / 260) ** 2 + ((_yy - 135) / 170) ** 2)
    img = img * np.clip(v, 0.55, 1)[..., None]
    return cv2.resize(np.clip(img, 0, 255).astype(np.uint8), (W, H), interpolation=cv2.INTER_CUBIC)

# ---------------------------------------------------------------- devices
SCREEN_W, SCREEN_H = 390, 844  # css px of the captured screens

class Phone:
    """An iPhone-like mockup; the screen can scroll through a tall screenshot."""
    def __init__(self, shot, height=860):
        self.src = cv2.cvtColor(cv2.imread(f"{SHOTS}/{shot}.png"), cv2.COLOR_BGR2RGB)
        self.scale = height / 900
        self.sw = int(round(SCREEN_W * self.scale * 900 / 844 * 844 / 900 * 900 / 870))
        self.sw = int(height * 0.462)
        self.sh = int(self.sw * SCREEN_H / SCREEN_W)
        pad = int(self.sw * 0.045)
        self.pad = pad
        self.w, self.h = self.sw + 2 * pad, self.sh + 2 * pad
        rad = int(self.sw * 0.16)
        body = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        d = ImageDraw.Draw(body)
        d.rounded_rectangle((0, 0, self.w - 1, self.h - 1), rad + pad, fill=(18, 22, 20, 255), outline=(70, 80, 76, 255), width=3)
        self.body = np.array(body)
        m = Image.new("L", (self.sw, self.sh), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, self.sw - 1, self.sh - 1), rad, fill=255)
        self.mask = np.array(m)[..., None].astype(np.float32) / 255
        isl = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        iw, ih = int(self.sw * .3), int(self.sw * .085)
        ImageDraw.Draw(isl).rounded_rectangle(((self.w - iw) // 2, pad + int(self.sw * .03), (self.w + iw) // 2, pad + int(self.sw * .03) + ih), ih // 2, fill=(0, 0, 0, 255))
        self.island = np.array(isl)
        # content resized to the screen width; tall screenshots scroll
        r = self.sw / self.src.shape[1]
        self.content = cv2.resize(self.src, (self.sw, int(self.src.shape[0] * r)), interpolation=cv2.INTER_AREA)
        # status bar (time, signal, battery) above the app, so the island never covers the page
        self.sb = int(self.sw * 0.13)
        top = self.content[2, self.sw // 2].astype(int)
        bar = Image.new("RGB", (self.sw, self.sb), tuple(int(c) for c in top))
        dark = sum(top) < 380
        ink = (255, 255, 255) if dark else (15, 26, 22)
        d = ImageDraw.Draw(bar)
        fs = max(10, int(self.sw * 0.042))
        d.text((int(self.sw * 0.11), int(self.sb * 0.36)), "9:41", font=font(FONT_B, fs), fill=ink)
        bx = int(self.sw * 0.80); by = int(self.sb * 0.42)
        for k in range(4): d.rectangle((bx + k * 5, by + 8 - k * 2, bx + k * 5 + 3, by + 10), fill=ink)
        d.rounded_rectangle((bx + 26, by, bx + 26 + int(fs * 1.5), by + int(fs * .7)), 3, outline=ink, width=2)
        d.rectangle((bx + 29, by + 3, bx + 23 + int(fs * 1.3), by + int(fs * .7) - 3), fill=ink)
        self.bar = np.array(bar)
        self.max_scroll = max(0, self.content.shape[0] - (self.sh - self.sb))
        shadow = np.zeros((self.h + 160, self.w + 160), np.float32)
        cv2.rectangle(shadow, (80 + 30, 80 + 60), (80 + self.w - 30, 80 + self.h + 10), 1.0, -1)
        self.shadow = cv2.GaussianBlur(shadow, (0, 0), 38)
        self._last = None

    def render(self, scroll=0.0):
        """Phone as RGBA; scroll is 0..1 of the scrollable height."""
        key = int(scroll * self.max_scroll)
        if self._last and self._last[0] == key: return self._last[1]
        img = self.body.copy()
        ch = self.sh - self.sb
        crop = self.content[key:key + ch]
        if crop.shape[0] < ch:
            crop = np.vstack([crop, np.full((ch - crop.shape[0], self.sw, 3), 245, np.uint8)])
        crop = np.vstack([self.bar, crop])
        p = self.pad
        scr = img[p:p + self.sh, p:p + self.sw]
        a = self.mask
        scr[..., :3] = (scr[..., :3] * (1 - a) + crop * a).astype(np.uint8)
        scr[..., 3] = np.maximum(scr[..., 3], (a[..., 0] * 255).astype(np.uint8))
        isl = self.island[..., 3:4].astype(np.float32) / 255
        img[..., :3] = (img[..., :3] * (1 - isl) + self.island[..., :3] * isl).astype(np.uint8)
        self._last = (key, img)
        return img

def warp(rgba, yaw_deg, scale=1.0, tilt_deg=0.0):
    """Rotate a flat card around its vertical axis (yaw) with perspective; returns (img, cx_offset, cy_offset)."""
    h, w = rgba.shape[:2]
    if abs(yaw_deg) < 0.05 and abs(tilt_deg) < 0.05:
        if scale != 1.0: rgba = cv2.resize(rgba, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)
        return rgba
    a, b = math.radians(yaw_deg), math.radians(tilt_deg)
    f = 2400.0
    pts = []
    for x, y in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]:
        X, Z = x * math.cos(a), x * math.sin(a)
        Y, Z2 = y * math.cos(b), Z + y * math.sin(b)
        k = f / (f + Z2)
        pts.append((X * k * scale, Y * k * scale))
    pts = np.array(pts, np.float32)
    mn = pts.min(0); pts -= mn
    ow, oh = int(math.ceil(pts[:, 0].max())) + 2, int(math.ceil(pts[:, 1].max())) + 2
    M = cv2.getPerspectiveTransform(np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32), pts)
    return cv2.warpPerspective(rgba, M, (ow, oh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))

def draw_phone(frame, phone, cx, cy, scroll=0.0, yaw=0.0, scale=1.0, alpha=1.0, tilt=0.0):
    img = warp(phone.render(scroll), yaw, scale, tilt)
    sh = cv2.resize(phone.shadow, (int(phone.shadow.shape[1] * scale), int(phone.shadow.shape[0] * scale)))
    sh_rgba = np.zeros(sh.shape + (4,), np.uint8); sh_rgba[..., 3] = (sh * 150).astype(np.uint8)
    paste_c(frame, sh_rgba, cx + 25 * scale, cy + 35 * scale, alpha)
    paste_c(frame, img, cx, cy, alpha)

class Browser:
    def __init__(self, shot, width=1500):
        src = cv2.cvtColor(cv2.imread(f"{SHOTS}/{shot}.png"), cv2.COLOR_BGR2RGB)
        bar = 44
        cw = width; ch = int(src.shape[0] * cw / src.shape[1])
        ch = min(ch, int(cw * 0.62))
        content = cv2.resize(src, (cw, int(src.shape[0] * cw / src.shape[1])), interpolation=cv2.INTER_AREA)[:ch]
        im = rounded_rgba(cw, ch + bar, 18, (240, 243, 241, 255))
        d = ImageDraw.Draw(im)
        for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
            d.ellipse((20 + i * 24, 15, 34 + i * 24, 29), fill=c)
        d.rounded_rectangle((cw // 2 - 230, 10, cw // 2 + 230, 34), 10, fill=(255, 255, 255))
        d.text((cw // 2 - 70, 12), "playconnect.onrender.com/staff", font=font(FONT_R, 15), fill=(110, 120, 115))
        arr = np.array(im)
        m = np.array(rounded_rgba(cw, ch + bar, 18, (255, 255, 255, 255)))[..., 3]
        arr[bar:, :, :3] = content
        arr[..., 3] = m
        self.img = arr

# ---------------------------------------------------------------- UI bits drawn for the film
def card(w, h, fill=(255, 255, 255, 22), outline=(255, 255, 255, 40), r=28):
    return np.array(rounded_rgba(w, h, r, fill, outline, 2))

def caption(frame, t, l1, l2, x, y, size=72, align="left", delay=0.2):
    for i, (txt, col) in enumerate([(l1, WHITE), (l2, ORANGE)]):
        p = ease_out(seg(t, delay + i * .18, delay + i * .18 + .8))
        im = text_img(txt, size, col)
        xx = x if align == "left" else (x - im.shape[1] if align == "right" else x - im.shape[1] / 2)
        paste(frame, im, xx, y + i * size * 1.12 + (1 - p) * 36, p)

def logo_mark(size):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, size - 1, size - 1), int(size * .3), fill=(19, 92, 68, 255))
    m = int(size * .24); wdt = max(3, int(size * .11))
    d.ellipse((m, m, size - m, size - m), outline=ORANGE + (255,), width=wdt)
    return np.array(im)

def chip(text, size=30, fill=(255, 255, 255, 30), color=WHITE, pad=22):
    t = text_img(text, size, color, FONT_SB)
    w, h = t.shape[1] + pad * 2, int(size * 1.9)
    im = np.array(rounded_rgba(w, h, h // 2, fill, (255, 255, 255, 60), 2))
    paste_into(im, t, pad - 4, (h - t.shape[0]) // 2 + 2)
    return im

def paste_into(dst, src, x, y):
    h, w = src.shape[:2]
    a = src[..., 3:4].astype(np.float32) / 255
    roi = dst[y:y + h, x:x + w]
    hh, ww = roi.shape[:2]
    a = a[:hh, :ww]; s = src[:hh, :ww]
    roi[..., :3] = (roi[..., :3] * (1 - a) + s[..., :3] * a).astype(np.uint8)
    roi[..., 3] = np.maximum(roi[..., 3], s[..., 3])

def info_card(title, body_lines, w=560, tag=None, tag_color=ORANGE, mono=None):
    lh = 40
    h = 120 + lh * len(body_lines) + (46 if mono else 0) + (50 if tag else 0)
    im = np.array(rounded_rgba(w, h, 30, (255, 255, 255, 250)))
    y = 30
    if tag:
        tg = text_img(tag.upper(), 22, tag_color, FONT_B); paste_into(im, tg, 34, y); y += 46
    paste_into(im, text_img(title, 40, (15, 26, 22), FONT_B), 32, y); y += 62
    for line in body_lines:
        paste_into(im, text_img(line, 27, (90, 104, 98), FONT_R), 34, y); y += lh
    if mono:
        paste_into(im, text_img(mono, 22, (19, 92, 68), FONT_M), 34, y + 8)
    return im

def banner(title, body, w=620):
    im = np.array(rounded_rgba(w, 132, 30, (250, 252, 251, 245)))
    mk = logo_mark(70); paste_into(im, mk, 24, 31)
    paste_into(im, text_img(title, 28, (15, 26, 22), FONT_B), 112, 22)
    paste_into(im, text_img(body, 24, (90, 104, 98), FONT_R), 113, 66)
    paste_into(im, text_img("now", 20, (130, 140, 136), FONT_R), w - 70, 24)
    return im

# ---------------------------------------------------------------- scenes
P = {}
def phone(name, height=860):
    k = (name, height)
    if k not in P: P[k] = Phone(name, height)
    return P[k]

def sc_intro(f, t, d):
    a = ease(seg(t, 0.2, 1.4))
    mk = logo_mark(150)
    paste_c(f, mk, W / 2 - 330 + (1 - a) * 40, H / 2 - 40, a, 0.85 + 0.15 * a)
    paste(f, text_img("Meet", 92, WHITE, FONT_SB), W / 2 - 230, H / 2 - 115 + (1 - a) * 30, a)
    paste(f, text_img("PlayConnect", 120, WHITE, FONT_B), W / 2 - 235, H / 2 - 40 + (1 - a) * 30, a)
    b = ease(seg(t, 1.6, 2.6))
    tag = text_img("Book a field. Never play alone.", 50, ORANGE, FONT_SB)
    paste(f, tag, W / 2 - tag.shape[1] / 2, H / 2 + 150 + (1 - b) * 30, b)
    c = ease(seg(t, 3.0, 4.0))
    sub = text_img("CSC 3324 Software Engineering  ·  Al Akhawayn University", 30, MINT, FONT_R)
    paste(f, sub, W / 2 - sub.shape[1] / 2, H / 2 + 240, c)

def sc_problem(f, t, d):
    caption(f, t, "Campus sport,", "still on paper.", 150, 150, 80)
    items = [("52.5%", "walk to the gym", "just to check if a court is free"),
             ("3 / 4", "is not a game", "a booked court still needs players"),
             ("0", "data for staff", "paper forms, no usage or no-shows")]
    for i, (big, l1, l2) in enumerate(items):
        p = ease_back(seg(t, 1.4 + i * 1.5, 2.3 + i * 1.5))
        im = np.array(rounded_rgba(500, 330, 34, (255, 255, 255, 26), (255, 255, 255, 50), 2))
        paste_into(im, text_img(big, 104, ORANGE, FONT_B), 36, 34)
        paste_into(im, text_img(l1, 40, WHITE, FONT_B), 40, 186)
        paste_into(im, text_img(l2, 27, MINT, FONT_R), 41, 246)
        paste(f, im, 150 + i * 560, 470 + (1 - p) * 60, clamp(p * 1.2))

def sc_home(f, t, d):
    caption(f, t, "Your week,", "at a glance.", 1080, 420, 84)
    e = ease(seg(t, 0, 1.6))
    lg = phone("00_login", 780)
    draw_phone(f, lg, 420 + (1 - e) * -80, 560 + (1 - e) * 200, yaw=lerp(24, 16, e), scale=.92, alpha=e * .9)
    hp = phone("01_home_full")
    s = ease(seg(t, d * .45, d * .9))
    draw_phone(f, hp, 760, 560 + (1 - e) * 420 + math.sin(t * .8) * 6, scroll=s * .35, yaw=lerp(-22, -9, e), alpha=e)

def sc_ai(f, t, d):
    caption(f, t, "Just ask.", "We find the game.", 150, 300, 84)
    e = ease(seg(t, 0, 1.4))
    draw_phone(f, phone("02_ai"), 1420, 560 + (1 - e) * 400 + math.sin(t * .7) * 6, yaw=lerp(-25, -10, e), alpha=e)
    # typed query bubble
    q = "padel tomorrow after 7, intermediate"
    n = int(len(q) * seg(t, 1.6, 4.2))
    b = ease(seg(t, 1.3, 1.9))
    if b > 0:
        bub = np.array(rounded_rgba(720, 96, 48, (255, 255, 255, 245)))
        paste_into(bub, text_img("✦", 34, ORANGE, FONT_B) if False else text_img(">", 34, ORANGE, FONT_B), 30, 22)
        paste_into(bub, text_img(q[:n] + ("|" if int(t * 2) % 2 == 0 and n < len(q) else ""), 32, (15, 26, 22), FONT_SB), 70, 22)
        paste(f, bub, 150, 560 + (1 - b) * 30, b)
    # parsed filters pop in
    x = 150
    for i, lab in enumerate(["sport: Padel", "level: Intermediate", "date: tomorrow", "from 19:00"]):
        p = ease_back(seg(t, 4.5 + i * .35, 5.1 + i * .35))
        c = chip(lab, 28, (19, 92, 68, 255))
        if p > 0: paste(f, c, x, 690 + (1 - p) * 25, clamp(p))
        x += c.shape[1] + 14
    p = ease(seg(t, 6.2, 7.0))
    paste(f, text_img("Runs on our server  ·  no external AI  ·  English, French, Darija", 30, MINT, FONT_R), 152, 800, p)

def sc_book(f, t, d):
    caption(f, t, "Book a court", "in three taps.", W / 2, 70, 76, align="center")
    names = ["03_book1", "04_book2", "05_book3"]
    for i, n in enumerate(names):
        e = ease(seg(t, 0.5 + i * .7, 2.0 + i * .7))
        x = [520, W / 2, 1400][i]
        yaw = [16, 0, -16][i]
        sc = .86 if i != 1 else .95
        draw_phone(f, phone(n, 760), x, 640 + (1 - e) * 500 + math.sin(t * .8 + i) * 5, yaw=yaw * (1 - .3 * ease(seg(t, 3, d))), scale=sc, alpha=e)
        lab = text_img(["1  Sport & place", "2  Live slot grid", "3  Game setup"][i], 30, MINT, FONT_SB)
        paste(f, lab, x - lab.shape[1] / 2, 1020 + (1 - e) * 40, e)

def sc_board(f, t, d):
    caption(f, t, "Short of players?", "Fill the game.", 150, 320, 84)
    e = ease(seg(t, 0, 1.4))
    for i, n in enumerate(["08_ranked", "07_social"]):
        ee = ease(seg(t, 1.2 + i * .6, 2.6 + i * .6))
        draw_phone(f, phone(n, 760), 1100 + i * 170, 560 + (1 - ee) * 300, yaw=-22, scale=.86, alpha=ee * .85)
    draw_phone(f, phone("06_board_full"), 1500, 560 + (1 - e) * 420 + math.sin(t * .7) * 6, scroll=ease(seg(t, 3, d - 1)) * .6, yaw=lerp(-20, -8, e), alpha=e)
    for i, r in enumerate(["Same level", "Free at 19:00", "Played together before"]):
        p = ease_back(seg(t, 4 + i * .5, 4.6 + i * .5))
        if p > 0: paste(f, chip(r, 28), 154 + [0, 230, 470][i], 600 + (1 - p) * 20, clamp(p))

def sc_suggest(f, t, d):
    caption(f, t, "AI suggests.", "You decide.", 1060, 360, 84)
    e = ease(seg(t, 0, 1.4))
    draw_phone(f, phone("09_suggest_full"), 640, 560 + (1 - e) * 420 + math.sin(t * .7) * 6, scroll=ease(seg(t, 1.5, d * .6)), yaw=lerp(22, 10, e), alpha=e)
    b = ease_back(seg(t, d * .55, d * .55 + .9))
    if b > 0:
        paste(f, banner("Omar Idrissi wants to join", "Padel · Tomorrow 20:00 · 3/4 players"), 1060, 640 + (1 - b) * 60, clamp(b))
    c = ease(seg(t, d * .7, d * .7 + .8))
    paste(f, text_img("Never uses gender, nationality or ethnicity", 30, MINT, FONT_R), 1064, 800, c)

def sc_ranked(f, t, d):
    caption(f, t, "Play ranked.", "Climb the board.", 150, 340, 84)
    e = ease(seg(t, 0, 1.4))
    draw_phone(f, phone("10_leaderboard"), 1420, 560 + (1 - e) * 420 + math.sin(t * .7) * 6, yaw=lerp(-24, -10, e), alpha=e)
    p = ease_back(seg(t, 2.2, 3.0))
    if p > 0:
        im = np.array(rounded_rgba(400, 170, 32, (255, 255, 255, 248)))
        paste_into(im, text_img("+16", 70, (31, 157, 92), FONT_B), 30, 26)
        paste_into(im, text_img("Elo rating", 28, (90, 104, 98), FONT_SB), 190, 42)
        paste_into(im, text_img("1000 → 1016", 28, (15, 26, 22), FONT_B), 190, 86)
        paste(f, im, 150, 600 + (1 - p) * 40, clamp(p))

def sc_staff(f, t, d):
    caption(f, t, "Staff see it all,", "in one place.", W / 2, 50, 72, align="center")
    br = _cache.setdefault("browser", Browser("12_staff", 1500).img)
    e = ease(seg(t, 0, 1.6))
    z = 0.78 + 0.08 * ease(seg(t, 1.5, d))
    img = warp(br, 0, z, tilt_deg=lerp(18, 6, e))
    paste_c(f, img, W / 2, 640 + (1 - e) * 300, e)

def sc_arch(f, t, d):
    src = _cache.get("arch")
    if src is None:
        a = cv2.cvtColor(cv2.imread(f"{SHOTS}/arch.png"), cv2.COLOR_BGR2RGB)
        rgba = np.dstack([a, np.full(a.shape[:2], 255, np.uint8)])
        m = np.array(rounded_rgba(a.shape[1], a.shape[0], 30, (255, 255, 255, 255)))[..., 3]
        rgba[..., 3] = m
        _cache["arch"] = src = rgba
    caption(f, t, "Layered architecture,", "deployed as three tiers.", W / 2, 22, 50, align="center")
    # Ken Burns over regions of the 2000x1440 diagram: (cx, cy, zoom)
    keys = [(0.0, (1000, 720, .52)), (.18, (1000, 720, .52)), (.30, (640, 700, 1.05)), (.50, (640, 700, 1.05)),
            (.62, (1000, 1310, .95)), (.75, (1000, 720, .52)), (1.0, (1000, 720, .52))]
    u = t / d
    for (u0, k0), (u1, k1) in zip(keys, keys[1:]):
        if u0 <= u <= u1:
            x = ease(seg(u, u0, u1)); cx, cy, z = (lerp(a, b, x) for a, b in zip(k0, k1)); break
    e = ease(seg(t, 0, 1.2))
    # crop a window of the diagram and scale it into a 1700x820 viewport
    vw, vh = 1560, 760
    padded = _cache.get("arch_pad")
    if padded is None:
        M = 1600
        padded = np.zeros((src.shape[0] + 2 * M, src.shape[1] + 2 * M, 4), np.uint8)
        padded[M:M + src.shape[0], M:M + src.shape[1]] = src
        _cache["arch_pad"] = padded
    M = 1600
    sw_, sh_ = vw / z, vh / z
    x0, y0 = int(M + cx - sw_ / 2), int(M + cy - sh_ / 2)
    view = cv2.resize(padded[y0:int(y0 + sh_), x0:int(x0 + sw_)], (vw, vh), interpolation=cv2.INTER_AREA if z < 1 else cv2.INTER_LINEAR)
    paste_c(f, view, W / 2, 600 + (1 - e) * 60, e)
    labels = [(.22, .5, "Controllers  →  Services  →  Repositories"), (.55, .72, "PostgreSQL: one confirmed booking per slot"), (.76, 1.0, "Why not microservices? One small domain, no distributed transactions.")]
    for a0, a1, txt in labels:
        p = ease(seg(u, a0, a0 + .03)) * (1 - ease(seg(u, a1 - .02, a1)))
        if p > 0:
            c = chip(txt, 30, (11, 59, 44, 235), WHITE, 28)
            paste(f, c, W / 2 - c.shape[1] / 2, 990, p)

PATTERNS = [
    ("Factory Method", "Creational", ["GameCreator makes Private,", "Mixed and Club games"], "factory/game-creators.ts"),
    ("Facade", "Structural", ["book() and cancel() hide", "nine subsystems"], "facade/booking.facade.ts"),
    ("Adapter", "Structural", ["Email login ↔ AUI SSO,", "local search ↔ future LLM"], "adapter/"),
    ("Observer", "Behavioral", ["EventBus → notifications", "and live Socket.IO updates"], "observer/"),
    ("Strategy", "Behavioral", ["Swappable matchmaking:", "rules, then rating-aware"], "strategy/scoring.ts"),
]
TAGC = {"Creational": (19, 120, 86), "Structural": (210, 120, 20), "Behavioral": (60, 90, 200)}

def sc_patterns(f, t, d):
    caption(f, t, "Five patterns,", "each with a job.", W / 2, 60, 72, align="center")
    cards = _cache.setdefault("pcards", [info_card(n, b, 520, tg, TAGC[tg], m) for n, tg, b, m in PATTERNS])
    pos = [(W / 2 - 560, 470), (W / 2, 470), (W / 2 + 560, 470), (W / 2 - 280, 800), (W / 2 + 280, 800)]
    seg_len = (d - 2.5) / 5
    for i, (cimg, (x, y)) in enumerate(zip(cards, pos)):
        p = ease_back(seg(t, .6 + i * .25, 1.3 + i * .25))
        active = 2.2 + i * seg_len <= t < 2.2 + (i + 1) * seg_len
        s = 1.0 + 0.07 * (ease(seg(t, 2.2 + i * seg_len, 2.6 + i * seg_len)) - ease(seg(t, 2.2 + (i + 1) * seg_len - .3, 2.2 + (i + 1) * seg_len)))
        paste_c(f, cimg, x, y + (1 - p) * 60, clamp(p) * (1.0 if active or t < 2.2 else .55), s * (0.94 + 0.06 * clamp(p)))

STACK = [("Client", ["React 19", "Vite", "TypeScript"]), ("Server", ["Node.js", "Express", "Socket.IO", "Zod"]),
         ("Data", ["PostgreSQL", "Prisma migrations"]), ("AI", ["Local smart search", "Explainable matchmaking"]),
         ("Quality", ["Vitest", "Supertest", "GitHub Actions", "Render"])]

def sc_stack(f, t, d):
    caption(f, t, "One language,", "end to end.", 150, 120, 84)
    y = 420; k = 0
    for gi, (grp, items) in enumerate(STACK):
        p = ease(seg(t, .8 + gi * .55, 1.4 + gi * .55))
        paste(f, text_img(grp.upper(), 26, ORANGE, FONT_B), 150, y + 14, p)
        x = 360
        for it in items:
            q = ease_back(seg(t, 1.0 + gi * .55 + k * .02, 1.6 + gi * .55 + k * .02)); k += 1
            c = chip(it, 30, (255, 255, 255, 34))
            paste(f, c, x, y + (1 - q) * 20, clamp(q)); x += c.shape[1] + 16
        y += 112
    p = ease(seg(t, 1.5, 2.6))
    draw_phone(f, phone("01_home", 760), 1600, 590 + (1 - p) * 300 + math.sin(t * .8) * 6, yaw=-18, scale=.9, alpha=p)

def counter(f, value, label, cx, y, p, color=ORANGE, size=200):
    txt = text_img(str(int(round(value))), size, color, FONT_B)
    paste(f, txt, cx - txt.shape[1] / 2, y, p)
    lab = text_img(label, 34, MINT, FONT_SB)
    paste(f, lab, cx - lab.shape[1] / 2, y + size * 1.25, p)

def sc_tests(f, t, d):
    caption(f, t, "Tested where", "it matters.", 150, 90, 80)
    p1 = ease(seg(t, 1, 2))
    counter(f, 50 * ease(seg(t, 1, 3)), "students book the same slot", 470, 400, p1)
    pa = ease(seg(t, 3.2, 4))
    paste(f, text_img("→", 150, WHITE, FONT_B), 780, 420, pa)
    p2 = ease_back(seg(t, 4, 4.8))
    counter(f, 1, "confirmed booking", 1060, 400, clamp(p2), (120, 220, 160))
    p3 = ease(seg(t, d * .5, d * .5 + 1))
    counter(f, 89 * ease(seg(t, d * .5, d * .5 + 2.2)), "automated tests, all green", 1560, 400, p3, WHITE)
    for i, c in enumerate(["Equivalence partitions", "Boundary values", "Integration", "CI on every push"]):
        q = ease_back(seg(t, d * .62 + i * .3, d * .62 + .6 + i * .3))
        if q > 0:
            ch = chip(c, 30, (19, 92, 68, 255))
            paste(f, ch, 230 + i * 390 - ch.shape[1] / 2 + 160, 860 + (1 - q) * 20, clamp(q))

def sc_outro(f, t, d):
    a = ease(seg(t, 0.2, 1.6))
    paste_c(f, logo_mark(170), W / 2, H / 2 - 190, a, .8 + .2 * a)
    tt = text_img("PlayConnect", 130, WHITE, FONT_B)
    paste(f, tt, W / 2 - tt.shape[1] / 2, H / 2 - 80 + (1 - a) * 30, a)
    b = ease(seg(t, 1.2, 2.2))
    tg = text_img("Book a field. Never play alone.", 50, ORANGE, FONT_SB)
    paste(f, tg, W / 2 - tg.shape[1] / 2, H / 2 + 100, b)
    c = ease(seg(t, 2.2, 3.2))
    tm = text_img("Khalil Berjaoui  ·  Mohamed Amine Rachid  ·  Yassine Sadik  ·  Salma", 32, MINT, FONT_R)
    paste(f, tm, W / 2 - tm.shape[1] / 2, H / 2 + 200, c)
    tm2 = text_img("CSC 3324 Software Engineering  ·  Al Akhawayn University  ·  2026", 28, MINT, FONT_R)
    paste(f, tm2, W / 2 - tm2.shape[1] / 2, H / 2 + 250, c)

def sc_run(f, t, d):
    caption(f, t, "Run it in", "one command.", 150, 200, 84)
    e = ease(seg(t, .4, 1.4))
    term = np.array(rounded_rgba(900, 430, 28, (12, 20, 17, 245), (60, 90, 75, 255), 2))
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        im = Image.new("RGBA", (16, 16)); ImageDraw.Draw(im).ellipse((0, 0, 15, 15), fill=c); paste_into(term, np.array(im), 28 + i * 26, 24)
    lines = [("$ git clone …/playconnect.git", WHITE, 1.2), ("$ npm install", WHITE, 2.6), ("$ npm run demo", (247, 185, 85), 4.0),
             ("[playconnect] creating the demo database…", MINT, 5.4), ("[playconnect] loading demo data…", MINT, 6.2),
             ("[playconnect] ready: open http://localhost:4000", (120, 220, 160), 7.2)]
    frame_term = term.copy()
    for k, (txt, col, at) in enumerate(lines):
        n = int(len(txt) * seg(t, at, at + (0.9 if txt.startswith("$") else 0.3)))
        if n > 0: paste_into(frame_term, text_img(txt[:n], 30, col, FONT_M), 40, 80 + k * 54)
    paste(f, frame_term, 900, 330 + (1 - e) * 60, e)
    p = ease(seg(t, 8.0, 9.0))
    paste(f, text_img("No setup  ·  no accounts  ·  no API keys", 34, MINT, FONT_SB), 154, 480, p)

SCENES = {"run": sc_run, "intro": sc_intro, "problem": sc_problem, "home": sc_home, "ai": sc_ai, "book": sc_book, "board": sc_board,
          "suggest": sc_suggest, "ranked": sc_ranked, "staff": sc_staff, "arch": sc_arch, "patterns": sc_patterns,
          "stack": sc_stack, "tests": sc_tests, "outro": sc_outro}

# ---------------------------------------------------------------- audio
def decode(path):
    raw = subprocess.run([FF, "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768

def music(n):
    """Soft ambient pad (Am, F, C, G) with a gentle pulse; generated, royalty free."""
    t = np.arange(n) / SR
    chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
    out = np.zeros(n, np.float32)
    bar = 4.0
    for i in range(int(n / SR / bar) + 2):
        notes = chords[i % 4]
        s0 = int(i * bar * SR); s1 = min(n, int((i + 1.25) * bar * SR))
        if s0 >= n: break
        tt = t[s0:s1] - i * bar
        env = np.minimum(1, tt / 1.2) * np.exp(-np.maximum(0, tt - bar) * 2.5)
        for m in notes + [notes[0] - 12]:
            fr = 440 * 2 ** ((m - 69) / 12)
            out[s0:s1] += (np.sin(2 * np.pi * fr * tt) + .3 * np.sin(4 * np.pi * fr * tt + .3)) * env * .05
        # soft high pluck on beats
        for b in range(4):
            bs = s0 + int(b * SR)
            if bs >= n: break
            be = min(n, bs + int(.6 * SR)); tb = t[bs:be] - t[bs]
            fr = 440 * 2 ** ((notes[(b + i) % 3] + 12 - 69) / 12)
            out[bs:be] += np.sin(2 * np.pi * fr * tb) * np.exp(-tb * 6) * .025
    out = np.convolve(out, np.ones(40) / 40, mode="same")
    return out

# ---------------------------------------------------------------- timeline + encode
def main():
    script = json.load(open(f"{V}/script.json", encoding="utf-8"))
    pad_before, pad_after, xf = 0.5, 0.9, 0.6
    timeline, voice = [], []
    t0 = 0.0
    for s in script:
        clip = decode(f"{V}/audio/{s['id']}.mp3")
        dur = pad_before + len(clip) / SR + pad_after
        if s["id"] == "intro": dur += 1.0
        timeline.append((s["id"], t0, dur))
        voice.append((t0 + pad_before + (1.0 if s["id"] == "intro" else 0), clip))
        t0 += dur - xf
    total = t0 + xf + 0.5
    print(f"total {total:.1f}s, {len(timeline)} scenes")

    if PREVIEW:
        os.makedirs(f"{V}/preview", exist_ok=True)
        for sid, st, du in timeline:
            for k, frac in enumerate([.15, .55, .92]):
                fr = frame_at(timeline, st + du * frac)
                cv2.imwrite(f"{V}/preview/{sid}_{k}.jpg", cv2.resize(fr, (960, 540)))
        return

    n = int(total * SR)
    track = np.zeros(n, np.float32)
    for start, clip in voice:
        a = int(start * SR); track[a:a + len(clip)] += clip[: max(0, n - a)]
    bg = music(n)
    duck = np.ones(n, np.float32) * .9
    mix = track * 1.0 + bg * duck
    fade = np.minimum(1, np.minimum(np.arange(n) / (SR * 2), (n - np.arange(n)) / (SR * 3)))
    mix = mix * np.maximum(fade, (track != 0))
    mix = np.clip(mix / max(1e-6, np.abs(mix).max()) * .9, -1, 1)
    with wave.open(f"{V}/audio/mix.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes())

    proc = subprocess.Popen([FF, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                             "-i", f"{V}/audio/mix.wav", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                             "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
    frames = int(total * FPS)
    for i in range(frames):
        proc.stdin.write(frame_at(timeline, i / FPS).tobytes())
        if i % 300 == 0: print(f"frame {i}/{frames}", flush=True)
    proc.stdin.close(); proc.wait()
    print("done", OUT)

def frame_at(timeline, T):
    out = None
    for sid, st, du in timeline:
        if st <= T < st + du:
            f = background(T)
            SCENES[sid](f, T - st, du)
            fade_in = clamp((T - st) / 0.6) if st > 0 else 1.0
            if out is None:
                out = f if fade_in >= 1 else (f.astype(np.float32) * fade_in).astype(np.uint8)
            else:
                out = cv2.addWeighted(out, 1 - fade_in, f, fade_in, 0)
    if out is None:
        out = background(T)
    return out

if __name__ == "__main__":
    main()
