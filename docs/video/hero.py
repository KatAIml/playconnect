import sys
V, M = sys.argv[1], sys.argv[2]
sys.argv = ["render.py", V, "x.mp4"]
sys.path.insert(0, V)
import render as R
import cv2, numpy as np

f = R.background(12.0)
R.paste(f, R.logo_mark(96), 120, 250)
R.paste(f, R.text_img("PlayConnect", 104, R.WHITE, R.FONT_B), 236, 236)
R.paste(f, R.text_img("Book a field. Never play alone.", 46, R.ORANGE, R.FONT_SB), 124, 380)
for i, line in enumerate(["Live court booking, matchmaking and", "social lobbies for Al Akhawayn University", "students and Sports Center staff."]):
    R.paste(f, R.text_img(line, 30, R.MINT, R.FONT_R), 126, 470 + i * 44)
x = 126
for c in ["React + TypeScript", "Node + Express", "PostgreSQL", "90+ tests"]:
    ch = R.chip(c, 24); R.paste(f, ch, x, 630); x += ch.shape[1] + 12
R.draw_phone(f, R.phone("10_leaderboard", 700), 1110, 600, yaw=18, scale=.9, alpha=.95)
R.draw_phone(f, R.phone("04_book2", 760), 1390, 570, yaw=10, scale=.95, alpha=1)
R.draw_phone(f, R.phone("01_home", 860), 1690, 540, yaw=-10, scale=.95, alpha=1)
cv2.imwrite(f"{M}/hero.png", f[:, :], [cv2.IMWRITE_PNG_COMPRESSION, 9])

# screens strip: plain rounded screenshots side by side
names = ["01_home", "02_ai", "04_book2", "06_board", "09_suggest", "10_leaderboard"]
tiles = []
for n in names:
    im = cv2.imread(f"{V}/shots/{n}.png")
    im = cv2.resize(im, (390, 844), interpolation=cv2.INTER_AREA)
    mask = np.zeros(im.shape[:2], np.uint8); cv2.rectangle(mask, (0, 0), (389, 843), 255, -1)
    r = 36
    mask[:r, :r] = 0; mask[:r, -r:] = 0; mask[-r:, :r] = 0; mask[-r:, -r:] = 0
    for cx, cy in [(r, r), (389 - r, r), (r, 843 - r), (389 - r, 843 - r)]: cv2.circle(mask, (cx, cy), r, 255, -1)
    bg = np.full((884, 420, 3), 245, np.uint8)
    roi = bg[20:864, 15:405]; roi[mask > 0] = im[mask > 0]
    tiles.append(bg)
cv2.imwrite(f"{M}/screens.png", np.hstack(tiles))
staff = cv2.imread(f"{V}/shots/12_staff.png")
cv2.imwrite(f"{M}/staff.jpg", cv2.resize(staff, (1440, int(staff.shape[0] * 1440 / staff.shape[1]))), [cv2.IMWRITE_JPEG_QUALITY, 85])
print("ok")
