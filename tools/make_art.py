"""《上浮》像素素材產生器：所有圖片都由這支程式畫出來，沒有外部圖庫。
做法：用橢球與管狀體堆出高度與法線 → 左上方打光 → 套用有限色階與網點 → 加深色描邊。
執行：python3 tools/make_art.py
"""
import json, math, os, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
os.makedirs(OUT, exist_ok=True)
L = np.array([-0.45, -0.62, 0.64]); L /= np.linalg.norm(L)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47

def hx(s): return [int(s[i:i+2], 16) for i in (0, 2, 4)]
R = {k: np.array([hx(c) for c in v.split()]) for k, v in {
    'brass': '3a1c1e 7a3a24 b86a2c e8a63c ffd970 fff6c4',
    'steel': '141c2e 2a3a54 4a6480 7c9cb0 b4d0d4 f0fcf4',
    'glass': '0a3a4a 127a8a 2cc4c0 7cf4dc d8fff0 ffffff',
    'krill': '4a1230 8c1e3c d43c48 ff7a5c ffb48c ffe8c8',
    'jelly': '2c1450 56248c 8c3cc4 c86cec f0a8fc ffe4ff',
    'manta': '0c1638 1c2c64 30509c 5484cc 94bcec dcf0fc',
    'belly': '4a4a68 7c7c94 aeb2bc d4dad4 f0f4e4 ffffff',
    'cuda':  '10283c 1c4c5c 34807c 68b89c b4e4bc f0fcdc',
    'puff':  '4c2410 8c4c14 d08820 f4bc3c fce47c fffcd0',
    'spine': '4a1a1a 8c3424 d06434 f09c5c fcd094 fff4dc',
    'shell': '3c1420 702430 b0483c dc8054 f4bc84 fcecc4',
    'flesh': '3c1038 702050 b03c64 e4707c fcaca0 fce4d0',
    'angler':'180c1c 341a30 582c44 84485a b47474 e4b09c',
    'tooth': '6a5a5a 9c9080 ccc4a4 ece8cc fcfcf0 ffffff',
    'squid': '3c0c24 701830 ac2c38 dc5444 f48c68 fcd0a8',
    'rust':  '1c1018 3c1c20 6c3024 a0502c cc8048 ecbc84',
    'hull':  '0c1420 1c2838 344858 587080 88a0a4 c4d4cc',
    'glow':  '1c8c94 34ccc0 7cfce0 ccfff0 ffffff ffffff',
    'amber': 'c0501c f0882c ffc048 ffe88c fffcd4 ffffff',
    'red':   '8c1430 d42040 ff4c4c ff9470 ffd8b0 ffffff',
    'eye':   '101018 101018 202030 f0f0f0 ffffff ffffff',
    'green': '0c3c28 187044 34a854 74dc70 c4fc9c f4ffdc',
    'kelp':  '06201c 0c3028 144438 1e5a44 2c7050 48886a',
    'net':   '2c3430 48544c 6c7c6c 98a890 c4d0b0 ecf4dc',
}.items()}
EMIT = {'glow', 'amber', 'red'}
MATS = list(R)

class Cv:
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.z = np.full((h, w), -1e9); s.shade = np.zeros((h, w)); s.m = np.full((h, w), -1)
        s.y, s.x = np.mgrid[0:h, 0:w] + 0.5
    def put(s, mask, z, shade, mat):
        k = mask & (z > s.z)
        s.z[k] = z[k]; s.shade[k] = shade[k]; s.m[k] = MATS.index(mat)
    def ball(s, cx, cy, rx, ry, mat, rot=0, z=0, hz=None, lift=0):
        hz = hz or min(rx, ry)
        c, n = math.cos(rot), math.sin(rot)
        dx, dy = s.x - cx, s.y - cy
        u, v = (dx*c + dy*n)/rx, (-dx*n + dy*c)/ry
        d = u*u + v*v; mask = d < 1
        w = np.sqrt(np.clip(1-d, 0, 1))
        nx, ny = (u*c/rx - v*n/ry)*min(rx, ry), (u*n/rx + v*c/ry)*min(rx, ry)
        l = np.sqrt(nx*nx+ny*ny+w*w)+1e-6
        s.put(mask, z + w*hz, (nx*L[0]+ny*L[1]+w*L[2])/l + lift, mat)
        return s
    def tube(s, pts, r0, r1, mat, z=0, lift=0, bands=0):
        pts = np.array(pts, float)
        seg = np.hypot(*np.diff(pts, axis=0).T); t = np.r_[0, np.cumsum(seg)]
        n = max(3, int(t[-1]*1.5))
        for i, q in enumerate(np.linspace(0, t[-1], n)):
            x, y = np.interp(q, t, pts[:, 0]), np.interp(q, t, pts[:, 1]); f = i/(n-1)
            r = r0 + (r1-r0)*f
            s.ball(x, y, r, r, mat, z=z, lift=lift + (0.22 if bands and int(q/bands) % 2 else 0))
        return s
    def poly(s, pts, mat, z=0, lift=0.5, slope=0.0):
        inside = np.zeros((s.h, s.w), bool); n = len(pts)
        for i in range(n):
            (x1, y1), (x2, y2) = pts[i], pts[(i+1) % n]
            c = ((y1 > s.y) != (y2 > s.y)) & (s.x < (x2-x1)*(s.y-y1)/((y2-y1) or 1e-9)+x1)
            inside ^= c
        cx = np.mean([p[0] for p in pts])
        s.put(inside, np.full_like(s.z, z), lift - slope*(s.x-cx)/s.w*2, mat)
        return s
    def rect(s, x, y, w, h, mat, z=0, lift=0.5):
        return s.poly([(x, y), (x+w, y), (x+w, y+h), (x, y+h)], mat, z, lift)
    def render(s, outline=True):
        rgb = np.zeros((s.h, s.w, 4), np.uint8); em = rgb.copy()
        by = np.tile(BAYER, (s.h//4+1, s.w//4+1))[:s.h, :s.w]
        q = np.clip(np.floor((s.shade*0.95+0.12)*5 + by*0.75 + 0.35), 0, 5).astype(int)
        # 高低差大的地方壓暗，讓部件分得出前後
        zz = np.where(s.m >= 0, s.z, np.nan)
        for dy, dx in ((0, 1), (1, 0)):
            d = np.roll(zz, (dy, dx), (0, 1)) - zz
            q = np.where(np.nan_to_num(d) > 3, np.maximum(q-2, 0), q)
        for i, name in enumerate(MATS):
            k = s.m == i
            if not k.any(): continue
            qq = np.maximum(q, 2) if name in EMIT else q
            rgb[k, :3] = R[name][qq[k]]; rgb[k, 3] = 255
            if name in EMIT: em[k] = rgb[k]
        if outline:
            a = s.m >= 0
            e = np.zeros_like(a)
            e[1:] |= a[:-1]; e[:-1] |= a[1:]; e[:, 1:] |= a[:, :-1]; e[:, :-1] |= a[:, 1:]
            rgb[e & ~a] = (8, 8, 20, 255)
        return rgb, em

manifest = {}
def save(name, frames, fps=8):
    ims = [f.render() if isinstance(f, Cv) else f for f in frames]
    h, w = ims[0][0].shape[:2]
    Image.fromarray(np.concatenate([i[0] for i in ims], 1)).save(f'{OUT}/{name}.png')
    emis = any(i[1].any() for i in ims)
    if emis: Image.fromarray(np.concatenate([i[1] for i in ims], 1)).save(f'{OUT}/{name}_e.png')
    manifest[name] = dict(w=w, h=h, n=len(ims), fps=fps, e=bool(emis))
T = lambda i, n: 2*math.pi*i/n

# ---------- 玩家：黃銅潛水器「燈籠號」 ----------
def sub(i, bank=0):
    c = Cv(34, 40); x = 17
    for s in (-1, 1):
        off = -s*bank*1.5
        c.ball(x+s*10+off*0, 24, 4 - s*bank*.7, 8, 'steel', z=-2)
        c.ball(x+s*10, 16.5, 2.4, 2.4, 'glow', z=1)
        c.rect(x+s*10-2, 24, 4, 2, 'brass', z=8, lift=.45)
        blade = 3.2*abs(math.cos(T(i, 4)+s))+.8
        c.rect(x+s*10-blade, 33, blade*2, 1.6, 'steel', z=-3, lift=.8)
    c.ball(x, 21, 8.5, 13, 'brass')
    c.rect(x-8, 25, 16, 1.5, 'brass', z=12, lift=.1)
    c.ball(x+bank, 14, 5, 5.5, 'glass', z=6)
    c.ball(x, 26, 2.2, 4.5, 'brass', z=8, lift=.15)
    c.poly([(x-1.5, 30), (x+1.5, 30), (x+3.5, 37), (x-3.5, 37)], 'brass', z=9, lift=.35)
    c.ball(x, 5.5, 2, 2, 'amber', z=4)
    return c
save('sub', [sub(i, b) for b in (-1, 0, 1) for i in range(2)])

# ---------- 小型敵人（頭朝下，向玩家游來） ----------
def krill(i):
    c = Cv(16, 22); a = math.sin(T(i, 4))*1.6
    c.tube([(8, 16), (8+a*.3, 11), (8+a, 6), (8+a*1.6, 2)], 3.8, 1.2, 'krill', bands=2.2)
    for s in (-1, 1):
        for k in range(3): c.tube([(8+s*3, 13-k*3), (8+s*(6+a*s*.4), 11-k*3)], .7, .5, 'krill', z=-4)
        c.tube([(8+s*1.5, 18), (8+s*4, 21)], .6, .5, 'krill', z=-4)
        c.ball(8+s*2.2, 16.5, 1.3, 1.3, 'amber', z=5)
    return c
save('krill', [krill(i) for i in range(4)], 10)

def jelly(i):
    c = Cv(34, 44); p = math.sin(T(i, 6)); rx = 13+p*1.6; ry = 11-p*1.5
    for k in range(5):
        x = 7+k*5
        c.tube([(x+math.sin(T(i, 6)+k+j*.8)*(j*.55), 17+j*4) for j in range(6)], 1.7, .7, 'jelly', z=-9, lift=-.1, bands=3)
    c.ball(17, 15, rx, ry, 'jelly')
    for k in range(6): c.ball(17+(k-2.5)*rx*.36, 22-abs(k-2.5)*.8, 2.6, 2.6, 'jelly', z=4, lift=.15)
    for x, y in ((13, 13), (21, 13), (17, 17)): c.ball(x, y, 2.4, 2, 'glow', z=9)
    return c
save('jelly', [jelly(i) for i in range(6)], 7)

def manta(i):
    c = Cv(56, 40); f = math.sin(T(i, 6)); x = 28
    c.tube([(x, 14), (x+f, 6), (x-f*2, 1)], 1.6, .6, 'manta', z=-5)
    for s in (-1, 1):
        c.poly([(x, 9), (x+s*13, 14+f), (x+s*(26-abs(f)*3), 13-f*6), (x+s*17, 24+f*2), (x+s*6, 30), (x, 31)], 'manta', z=0, lift=.42+.12*s*-1+f*.08)
        c.tube([(x+s*7, 16+f), (x+s*18, 17-f*2)], 1.2, .6, 'glow', z=6)
        c.tube([(x+s*4, 30), (x+s*6, 36)], 2, 1.2, 'manta', z=1)
        c.ball(x+s*6.5, 28, 1.6, 1.6, 'red', z=9)
    c.ball(x, 20, 7, 13, 'manta', z=2, lift=.05)
    return c
save('manta', [manta(i) for i in range(6)], 8)

def cuda(i):
    c = Cv(20, 52); a = math.sin(T(i, 4))*2.2; x = 10
    c.poly([(x+a, 8), (x+a-6, 0), (x+a, 4), (x+a+6, 0)], 'cuda', z=-3, lift=.35)
    c.tube([(x+a, 6), (x+a*.4, 18), (x, 30), (x, 38), (x, 45)], 2.2, 3, 'cuda', bands=4)
    c.ball(x, 27, 4.8, 14, 'cuda', z=1)
    c.ball(x-1, 28, 2, 10, 'belly', z=3)
    for s in (-1, 1):
        c.poly([(x+s*4, 24), (x+s*9, 17), (x+s*4, 31)], 'cuda', z=-2, lift=.3)
        c.ball(x+s*3, 38, 1.4, 1.4, 'red', z=9)
    c.poly([(x-2.6, 42), (x+2.6, 42), (x, 51)], 'tooth', z=3, lift=.5)
    return c
save('cuda', [cuda(i) for i in range(4)], 12)

def puffer(r, wob, hot=False):
    c = Cv(42, 42); x = y = 21
    for k in range(14):
        a = T(k, 14)+.2
        c.poly([(x+math.cos(a+.22)*r*.9, y+math.sin(a+.22)*r*.9), (x+math.cos(a-.22)*r*.9, y+math.sin(a-.22)*r*.9), (x+math.cos(a)*(r+4.5), y+math.sin(a)*(r+4.5))], 'red' if hot else 'spine', z=-1, lift=.6)
    c.ball(x, y, r, r*.96, 'puff')
    c.ball(x, y+r*.5, r*.6, r*.4, 'belly', z=5)
    for s in (-1, 1):
        c.ball(x+s*r*.55, y+r*.25, 2.4, 2.4, 'eye', z=r+2, lift=.6); c.ball(x+s*r*.55, y+r*.32, 1.1, 1.1, 'red' if hot else 'eye', z=r+5, lift=-2 if not hot else 0)
        c.ball(x+s*(r+1), y-1+wob, 2.2, 3.6, 'spine', z=-2)
    c.ball(x, y+r*.62, 1.8, 1.3, 'flesh', z=r+4)
    return c
save('puffer', [puffer(9, -1), puffer(9.6, 1), puffer(13, 0), puffer(15.5, 0, True)], 6)

def nautilus(i):
    c = Cv(48, 54); x, y = 24, 20
    for k in range(7):
        a = (k-3)*.28; w = math.sin(T(i, 6)+k)*2
        c.tube([(x+(k-3)*2.6, 32), (x+(k-3)*4+w*.4, 42), (x+(k-3)*4.8+w, 51)], 2, 1, 'flesh', z=-2, bands=3)
    c.ball(x, y, 19, 18, 'shell')
    for k in range(9):
        a = -2.9+k*.36
        c.tube([(x+4+math.cos(a)*4, y+4+math.sin(a)*4), (x+math.cos(a-.25)*18, y+math.sin(a-.25)*17)], .9, 1.7, 'rust', z=16, lift=.12)
    c.ball(x+3, y+4, 5, 5, 'shell', z=18)
    c.ball(x, 33, 11, 5, 'flesh', z=11)
    for s in (-1, 1): c.ball(x+s*6, 33, 2.4, 2.4, 'amber', z=20)
    return c
save('nautilus', [nautilus(i) for i in range(6)], 7)

def charge(i):
    c = Cv(18, 24); c.ball(9, 13, 6.5, 8.5, 'hull')
    c.rect(2, 11, 14, 2, 'rust', z=9, lift=.6); c.rect(2, 16, 14, 1.5, 'rust', z=9, lift=.4)
    c.rect(4, 2, 10, 2.5, 'steel', z=2, lift=.6); c.rect(8, 3, 2, 4, 'steel', z=1, lift=.4)
    if i: c.ball(9, 8, 2.2, 2.2, 'red', z=14)
    else: c.ball(9, 8, 2.2, 2.2, 'rust', z=14)
    return c
save('charge', [charge(0), charge(1)], 6)

# ---------- Boss ----------
def angler(i, mad=0):
    c = Cv(148, 128); x = 74; j = 3+3*math.sin(T(i, 6))+mad*4; f = math.sin(T(i, 6)+1)
    c.poly([(x-7, 22), (x-20, 2+f*2), (x, 9), (x+20, 2-f*2), (x+7, 22)], 'angler', z=-6, lift=.35)
    for s in (-1, 1):
        for k in range(5):
            c.tube([(x+s*46, 50+k*3), (x+s*(64-k*2), 34+k*8+f*3)], 2.4, 1, 'angler', z=-6, lift=.1)
        c.poly([(x+s*44, 44), (x+s*66, 32+f*3), (x+s*62, 64+f*3), (x+s*46, 62)], 'flesh', z=-9, lift=.12)
    c.ball(x, 54, 50, 42, 'angler', hz=34)
    c.ball(x, 82+j, 45, 26, 'angler', z=2, hz=24, lift=-.05)
    c.ball(x, 80+j*.4, 38, 17+j*.6, 'flesh', z=30, hz=2, lift=-.75)
    c.ball(x, 83+j*.4, 26, 10+j*.5, 'eye', z=33, hz=1, lift=-3)
    for k in range(11):
        u = (k-5)/5; h = 12-abs(u)*4 + (3 if k % 2 else 0)
        bx, by = x+u*35, 80+j*.4-math.sqrt(max(0, 1-(u*.92)**2))*(16+j*.6)
        c.poly([(bx-2.6, by), (bx+2.6, by), (bx+u*-2, by+h)], 'tooth', z=40, lift=.65)
        bx, by = x+(k-5)*6.4, 80+j*.4+math.sqrt(max(0, 1-(u*.86)**2))*(17+j*.6)
        c.poly([(bx-2.8, by+1), (bx+2.8, by+1), (bx-u*2, by-h-1)], 'tooth', z=41, lift=.5)
    for s in (-1, 1):
        c.ball(x+s*27, 46, 9, 8, 'angler', z=30, lift=.1); c.ball(x+s*27, 47, 5.5, 5, 'red' if mad else 'amber', z=38)
        c.ball(x+s*27, 48, 1.6, 3.6, 'eye', z=48, lift=-3)
    rng = np.random.RandomState(4)
    for k in range(26):
        a, r = rng.uniform(0, 6.28), rng.uniform(.3, .85)
        c.ball(x+math.cos(a)*44*r, 40+math.sin(a)*26*r, rng.uniform(1.5, 3.4), rng.uniform(1.5, 3), 'angler', z=32, lift=.12)
    c.tube([(x, 26), (x-6+f*2, 8), (x+8+f*4, 5), (x+18+f*5, 20), (x+18+f*6, 30)], 2.6, 1.4, 'angler', z=44, lift=.2)
    c.ball(x+18+f*6, 35, 6.5, 6.5, 'glow', z=60); c.ball(x+17+f*6, 34, 3, 3, 'glow', z=70, lift=1)
    return c
save('angler', [angler(i) for i in range(6)]+[angler(i, 1) for i in range(6)], 7)

def squid(i, mad=0):
    c = Cv(168, 176); x = 84; p = T(i, 6); f = math.sin(p)
    for k in range(8):
        u = (k-3.5)/3.5; s = 1 if u > 0 else -1
        pts = []
        for j in range(8):
            t = j/7
            pts.append((x+u*20+u*48*t**.8+math.sin(p+k*.9+j*.75)*7*t, 104+t*(66-abs(u)*22)+math.cos(p+k+j*.6)*3*t))
        c.tube(pts, 6.2, 1.5, 'squid', z=-8+(k % 2)*3, bands=4.5)
        for j in (2, 3, 4, 5): c.ball(pts[j][0], pts[j][1], 1.7, 1.7, 'tooth', z=2+(k % 2)*3)
    for s in (-1, 1):
        c.poly([(x+s*10, 6), (x+s*(48+f*4), 26+f*3), (x+s*(40+f*2), 46), (x+s*20, 58)], 'squid', z=-4, lift=.4-s*.1)
    c.ball(x, 48, 25, 46, 'squid', hz=24)
    c.poly([(x-11, 14), (x, 1), (x+11, 14)], 'squid', z=8, lift=.6)
    for k in range(6): c.ball(x, 18+k*11, 17-abs(k-3)*1.8, 1.4, 'flesh', z=22, lift=.05)
    c.ball(x, 96, 28, 19, 'squid', z=6, hz=20)
    for s in (-1, 1):
        c.ball(x+s*18, 97, 10.5, 10, 'tooth', z=22, lift=.05); c.ball(x+s*18, 98, 7.4, 7.2, 'red' if mad else 'amber', z=33)
        c.ball(x+s*18, 99, 5.2, 1.8, 'eye', z=46, lift=-3)
    for k in range(7): c.ball(x+(k-3)*5.2, 80+abs(k-3)*1.4, 1.5, 1.5, 'glow', z=30)
    return c
save('squid', [squid(i) for i in range(6)]+[squid(i, 1) for i in range(6)], 7)

def ship(i, mad=0):
    c = Cv(232, 124); x = 116; b = i % 2
    # 從海底仰望的拖網母船：船底、絞盤、螺旋槳
    c.poly([(6, 14), (30, 2), (202, 2), (226, 14), (214, 56), (170, 80), (62, 80), (18, 56)], 'hull', z=0, lift=.36)
    c.poly([(26, 14), (206, 14), (196, 48), (160, 66), (72, 66), (36, 48)], 'hull', z=2, lift=.2)
    for k in range(9): c.rect(30+k*21.5, 6, 1.4, 56, 'hull', z=3, lift=.02)
    for k in range(3): c.rect(20, 18+k*15, 192, 1.4, 'hull', z=3, lift=.5)
    rng = np.random.RandomState(9)
    for k in range(34):
        a, r = rng.uniform(24, 206), rng.uniform(4, 60)
        c.ball(a, r, rng.uniform(2, 8), rng.uniform(1.5, 4), 'rust', z=1.6, hz=2, lift=-.2)
    c.ball(x, 40, 13, 40, 'rust', z=6, hz=10)
    for s in (-1, 1):
        c.ball(x+s*66, 46, 21, 21, 'hull', z=8, hz=12); c.ball(x+s*66, 46, 15, 15, 'eye', z=20, hz=1, lift=-3)
        for k in range(4):
            a = T(i, 6)/4*1 + k*math.pi/2
            c.tube([(x+s*66, 46), (x+s*66+math.cos(a)*13, 46+math.sin(a)*13)], 2.4, 4, 'brass', z=22, lift=-.05)
        c.ball(x+s*66, 46, 4, 4, 'red' if mad else 'amber', z=34)
        c.rect(x+s*32-9, 60, 18, 24, 'steel', z=10, lift=.42); c.rect(x+s*32-6, 78, 12, 12, 'steel', z=12, lift=.2)
        c.ball(x+s*32, 90, 4.5, 4.5, 'amber' if b else 'rust', z=14)
        for k in range(5): c.tube([(x+s*(88+k*4), 54-k*4), (x+s*(92+k*4), 92+math.sin(T(i, 6)+k)*4-k*5)], 1.1, 1.1, 'net', z=5)
        for k in range(4): c.tube([(x+s*88, 60+k*8), (x+s*108, 52+k*8)], .9, .9, 'net', z=5)
    c.ball(x, 78, 19, 15, 'steel', z=14, hz=12); c.ball(x, 81, 12, 10, 'red' if mad else 'amber', z=28, hz=6); c.ball(x, 82, 5, 5, 'red', z=40, lift=.8)
    return c
save('ship', [ship(i) for i in range(6)]+[ship(i, 1) for i in range(6)], 9)

# ---------- 子彈、道具 ----------
def dot(w, h, col, core, ry=None, pts=None):
    c = Cv(w, h); c.ball(w/2, h/2, w/2-1, (ry or h/2)-1, col); 
    c.ball(w/2, h/2, max(1, w/2-3), max(1, (ry or h/2)-3), core, z=20, lift=1); return c
def solo(name, fr, fps=8): save(name, fr, fps)
solo('b_orb', [dot(10, 10, 'red', 'amber')]); solo('b_big', [dot(16, 16, 'red', 'amber')])
solo('b_dart', [dot(7, 14, 'amber', 'amber')])
def shot(w, h):
    c = Cv(w, h); c.ball(w/2, h/2, w/2-.6, h/2-.6, 'glow', lift=.35); return c
solo('shot', [shot(5, 13)]); solo('shot2', [shot(7, 17)])
def part(i):
    c = Cv(20, 20); a = T(i, 6)/6
    for k in range(6): b = a+k*math.pi/3; c.ball(10+math.cos(b)*6.6, 10+math.sin(b)*6.6, 2.4, 2.4, 'brass')
    c.ball(10, 10, 6.5, 6.5, 'brass', z=1); c.ball(10, 10, 3.2, 3.2, 'glow', z=9); return c
solo('part', [part(i) for i in range(6)], 10)
def repair(i):
    c = Cv(20, 20); c.ball(10, 10, 8.6, 8.6, 'green', hz=6); c.rect(8.4, 5, 3.4, 10, 'tooth', z=12, lift=.9); c.rect(5, 8.4, 10, 3.4, 'tooth', z=12, lift=.9); return c
solo('repair', [repair(0)])
def spark(i):
    c = Cv(12, 12); r = 3.4+math.sin(T(i, 4)); c.poly([(6, 6-r-1.4), (6+1.6, 6), (6, 6+r+1.4), (6-1.6, 6)], 'glow', lift=.8); c.poly([(6-r, 6), (6, 4.6), (6+r, 6), (6, 7.4)], 'glow', lift=.8); return c
solo('spark', [spark(i) for i in range(4)], 8)

def arm():
    c = Cv(48, 470); pts = [(24+math.sin(t*.022)*4, t) for t in range(-10, 452, 6)]
    c.tube(pts, 15, 6, 'squid', bands=11)
    for k, (x, y) in enumerate(pts[1::2]):
        q = 1-k/45; 
        for sd in (-1, 1): c.ball(x+sd*6*q, y, 3.4*q+.6, 3.4*q+.6, 'tooth', z=16); c.ball(x+sd*6*q, y, 1.6*q, 1.6*q, 'flesh', z=24, lift=-.4)
    return c
solo('arm', [arm()])

# ---------- 特效：水中爆炸（火球內核 + 向外翻滾的氣泡） ----------
def boom(size, n, seed):
    rng = np.random.RandomState(seed); fr = []
    y, x = np.mgrid[0:size, 0:size]+.5; c = size/2; d = np.hypot(x-c, y-c)/(size/2); ang = np.arctan2(y-c, x-c)
    ph = rng.uniform(0, 6.28, 6)
    puffs = [(0, 0, 1.)]+[(math.cos(a)*rng.uniform(.35, .6), math.sin(a)*rng.uniform(.35, .6), rng.uniform(.45, .7)) for a in np.linspace(0, 6.28, 9)[:-1]+rng.uniform(-.3, .3, 8)]
    nz = np.sin(ang*5+ph[0])*.05+np.sin(ang*9+ph[1])*.04
    P = [(rng.uniform(0, 6.28), rng.uniform(.62, 1), rng.uniform(.03, .08)) for _ in range(int(size*.36))]
    fire = np.array([hx(s) for s in 'ffffff fff4b0 ffc44c f47c30 b83c3c 5c2448'.split()])
    bub = [hx(s) for s in ('d8fff4', '7cdcd8', '2c8ca4')]
    for i in range(n):
        t = i/(n-1); im = np.zeros((size, size, 4), np.uint8)
        R0 = .22+.55*(1-(1-t)**2.4); hole = max(0, (t-.28)*1.15)
        X, Y = (x-c)/(size/2)/R0, (y-c)/(size/2)/R0
        v = np.min([np.hypot(X-px*(.7+t*.5), Y-py*(.7+t*.5))/(pr*(.95-t*.25)) for px, py, pr in puffs]+[np.hypot(X, Y)/.8], 0)+nz
        k = (v < 1) & (d+nz*1.4 > hole)
        idx = np.clip((v*2.2+t*4.4+np.tile(BAYER, (size//4+1, size//4+1))[:size, :size]*.9), 0, 5).astype(int)
        im[k, :3] = fire[idx[k]]; im[k, 3] = 255
        if t > .78: im[(np.indices((size, size)).sum(0) % 2 == 0)] = 0
        for a, s, r in P:
            rr = s*(1-(1-t)**2)*.95; rad = r*(1.15-t)*size/2*1.3
            if rad < .5: continue
            bx, by = c+math.cos(a)*rr*size/2, c+math.sin(a)*rr*size/2 - t*t*size*.05
            e = np.hypot(x-bx, y-by); ring = (e < rad) & ((e > rad-1.1) | (rad < 1.4))
            im[ring] = bub[min(2, int(t*3))]+[255]
        fr.append((im, im.copy()))
    return fr
save('boom', boom(48, 11, 3), 22); save('boomL', boom(112, 14, 5), 18)

# ---------- 捲動背景（上下可無縫接合） ----------
def noise(h, w, fy, fx, seed, oct=4):
    rng = np.random.RandomState(seed); out = np.zeros((h, w)); amp = 1
    for o in range(oct):
        gy, gx = fy*2**o, fx*2**o; g = rng.uniform(-1, 1, (gy, gx+2))
        yy, xx = np.arange(h)/h*gy, np.arange(w)/w*gx
        y0, x0 = yy.astype(int), xx.astype(int); ty, tx = yy-y0, xx-x0
        ty, tx = ty*ty*(3-2*ty), tx*tx*(3-2*tx)
        a = g[y0 % gy][:, x0]; b = g[y0 % gy][:, x0+1]; c = g[(y0+1) % gy][:, x0]; e = g[(y0+1) % gy][:, x0+1]
        out += amp*((a*(1-tx)+b*tx)*(1-ty[:, None])+(c*(1-tx)+e*tx)*ty[:, None]); amp *= .5
    return out/1.9
W, H = 288, 864
def q_ramp(v, ramp):
    ramp = np.array([hx(c) for c in ramp.split()]); by = np.tile(BAYER, (H//4, W//4))
    return ramp[np.clip(np.floor(v*len(ramp)+by*.9), 0, len(ramp)-1).astype(int)]
def rock(depth, ramp, seed, width, strata=0.0, holes=0.0):
    """兩側岩壁：先決定輪廓，再用高度場的斜率打光。"""
    edge = noise(H, 4, 7, 1, seed, 4)[:, :1]*46+width; edge2 = noise(H, 4, 6, 1, seed+1, 4)[:, :1]*46+width
    x = np.arange(W)[None, :]; rough = noise(H, W, 40, 14, seed+2, 4)
    dl = edge+rough*12-x; dr = edge2+rough*12-(W-1-x); d = np.maximum(dl, dr)
    h = np.sqrt(np.clip(d, 0, 60))*3.4 + noise(H, W, 30, 10, seed+3, 5)*17
    if strata: h += strata*np.abs(((np.arange(H)[:, None]*24/H + noise(H, W, 9, 3, seed+5, 2)*1.6) % 1)-.5)*8
    gy = np.roll(h, -1, 0)-np.roll(h, 1, 0); gx = np.gradient(h, axis=1)
    v = .40 + (gx*.62*np.where(dl > dr, 1, 1) + gy*.3)*.13 + np.clip(d, 0, 40)*-.004+noise(H, W, 12, 4, seed+6, 2)*.1
    rim = (d > 0) & (d < 1.6); v[rim] += .28
    im = np.zeros((H, W, 4), np.uint8); k = d > 0
    im[..., :3] = q_ramp(np.clip(v, 0, .999), ramp); im[..., 3] = k*255
    return im, d
def paste(bg, cv, x, y, flip=False, em=None):
    a, e = cv.render(); 
    if flip: a, e = a[:, ::-1], e[:, ::-1]
    for (src, dst) in ((a, bg), (e, em)):
        if dst is None: continue
        ys, xs = np.nonzero(src[..., 3])
        yy, xx = (ys+y) % H, xs+x; k = (xx >= 0) & (xx < W); dst[yy[k], xx[k]] = src[ys[k], xs[k]]
def wallx(d, y, left):
    row = d[y % H]; xs = np.nonzero(row <= 0)[0]
    return (xs.min() if left else xs.max()) if len(xs) else (30 if left else 258)

def bg(name, far, near, em): 
    Image.fromarray(far).save(f'{OUT}/{name}_far.png', compress_level=9); Image.fromarray(near).save(f'{OUT}/{name}_near.png')
    Image.fromarray(em).save(f'{OUT}/{name}_near_e.png')
def tubeworm(seed, tip='red'):
    r = np.random.RandomState(seed); c = Cv(40, 40)
    for k in range(9):
        x, h = 5+k*3.6, r.uniform(12, 30); b = r.uniform(-4, 4)
        c.tube([(20+(x-20)*.4, 38), (x, 38-h*.5), (x+b, 38-h)], 1.6, 1.9, 'tooth', z=k % 3*2, lift=-.25); c.ball(x+b, 37-h, 2.2, 3, tip, z=8)
    return c
def coral(seed, mat):
    r = np.random.RandomState(seed); c = Cv(56, 56)
    def br(x, y, a, l, w, n):
        x2, y2 = x+math.cos(a)*l, y+math.sin(a)*l; c.tube([(x, y), (x2, y2)], w, w*.8, mat, z=n)
        if n: 
            for s in (-1, 1): br(x2, y2, a+s*r.uniform(.25, .65), l*r.uniform(.66, .9), w*.76, n-1)
        else: c.ball(x2, y2, w*1.1, w*1.1, mat, z=4, lift=.25)
    br(28, 54, -1.57, 13, 4, 4); return c
def kelp(seed, n=150):
    r = np.random.RandomState(seed); c = Cv(44, n)
    for k in range(3):
        x0 = 12+k*9; p = r.uniform(0, 6); pts = [(x0+math.sin(p+t*.05)*6, n-t) for t in range(0, n-6-k*18, 5)]
        c.tube(pts, 1.4, 1, 'kelp', z=k*3, lift=-.2)
        for q, (x, y) in enumerate(pts[1::2]):
            s = 1 if q % 2 else -1; c.ball(x+s*5, y-2, 5.6, 2, 'kelp', rot=-s*.55, z=k*3-1, lift=-.12)
    return c
def wreck():
    c = Cv(120, 190)
    c.poly([(0, 6), (56, 0), (92, 40), (98, 110), (76, 170), (30, 188), (0, 186)], 'hull', z=0, lift=.16, slope=.2)
    for k in range(8): c.tube([(0, 16+k*22), (52, 12+k*22), (90-abs(k-3.5)*4, 26+k*20)], 2.6, 1.8, 'rust', z=5, lift=-.05)
    for k in range(5): c.ball(34+k % 2*4, 32+k*30, 6, 6, 'rust', z=7, hz=2); c.ball(34+k % 2*4, 32+k*30, 4, 4, 'amber' if k in (1, 4) else 'eye', z=12, hz=1, lift=-.4 if k in (1, 4) else -3)
    r = np.random.RandomState(2)
    for k in range(26): c.ball(r.uniform(4, 86), r.uniform(12, 176), r.uniform(3, 9), r.uniform(2, 6), 'rust', z=.5, hz=2, lift=-.3)
    return c

def far(ramp, seed, rays=False, ridge=None):
    v = .45+noise(H, W, 6, 3, seed, 4)*.55
    if rays:
        x = np.arange(W)[None, :]+np.arange(H)[:, None]*0; v = .5+noise(H, W, 5, 3, seed, 3)*.28
        for f, p, a in ((7, .4, .10), (13, 2., .07), (23, 1., .05)): v = v+a*np.sin((x/W)*2*math.pi*f/2.2+p+np.sin(np.arange(H)[:, None]/H*2*math.pi)*1.2)
    im = np.zeros((H, W, 4), np.uint8); im[..., :3] = q_ramp(np.clip(v, 0, .999), ramp); im[..., 3] = 255
    if ridge:
        w, d = rock(0, ridge, seed+40, 58); k = w[..., 3] > 0; im[k] = w[k]
    return im

# 第一關 深淵帶：黑色玄武岩海溝、熱泉管蟲
n1, d = rock(0, '0c0a18 16142a 24203c 383052 544468 7c6480', 11, 34, strata=1.2); e = np.zeros_like(n1)
r = np.random.RandomState(1)
for k in range(13):
    y = int(k*H/13+r.uniform(0, 30)); left = k % 2 == 0; x = wallx(d, y+30, left)
    paste(n1, tubeworm(k, 'red' if k % 3 else 'glow'), int(x-(26 if left else 14)), y, em=e)
bg('bg1', far('04040e 060614 0a081c 0e0c26 141030', 21, ridge='07071a 0b0a20 100e2a 171336'), n1, e)
# 第二關 幽暗帶：沉船與海藻林
n2, d = rock(0, '071420 0c2230 143444 20505a 347470 5c9c88', 31, 26, strata=.6); e = np.zeros_like(n2)
paste(n2, wreck(), -28, 90, em=e); paste(n2, wreck(), 288-92, 520, flip=True, em=e)
for k in range(14):
    y = int(k*H/14+r.uniform(0, 30)); left = k % 2 == 1; x = wallx(d, y+120, left); paste(n2, kelp(k, 110+k % 3*30), int(x-(30 if left else 16)), y, em=e)
bg('bg2', far('04101e 06182a 082238 0c2e48 123c58', 52, ridge='06182a 09243a 0e324a 15445c'), n2, e)
# 第三關 透光帶：珊瑚柱與陽光
n3, d = rock(0, '143c5c 1c5878 2c7c94 4ca4a8 84ccb8 c8ecd0', 71, 22, strata=.4); e = np.zeros_like(n3)
for k in range(22):
    y = int(k*H/22+r.uniform(0, 20)); left = k % 2 == 1; x = wallx(d, y+50, left)
    paste(n3, coral(k, ['krill', 'jelly', 'puff', 'flesh', 'spine'][k % 5]), int(x-(38 if left else 18)), y)
bg('bg3', far('125c8c 1a74a4 268cb8 38a8c8 58c4d4', 92, rays=True, ridge='14608e 1a70a0 2280b0'), n3, e)

# 結局：浮出海面的清晨
SW, SH = 288, 432; hz = 236; yy, xx = np.mgrid[0:SH, 0:SW]; by = np.tile(BAYER, (SH//4, SW//4))
sky = np.array([hx(c) for c in '2c3c7c 5c5c9c a4749c e48c84 fcb478 fcdc94 fff4c4'.split()]); sea = np.array([hx(c) for c in '103458 18507c 2478a0 48a8b8 fcc484 fff0c0'.split()])
r = np.hypot(xx-196, (yy-hz+16)*1.0); v = np.clip(yy/hz*.78+np.clip(1-r/190, 0, 1)*.35, 0, .999)
cl = noise(864, W, 60, 3, 5, 4)[:SH]; v = np.clip(v+np.clip(cl-.12, 0, 1)*.55*(yy < hz-26), 0, .999)
im = sky[np.clip(np.floor(v*7+by*.9), 0, 6).astype(int)]; im[r < 24] = hx('fffbe4')
wv = np.sin(xx*.09+np.sin(yy*.21)*3+yy*.9)*.5+np.sin(xx*.23-yy*1.7)*.35; f = (yy-hz)/(SH-hz)
glit = np.exp(-((xx-196)/(14+f*46))**2)*(1-f*.45); sv = .42-f*.42+wv*.09+glit*(.42+wv*.3)
se = sea[np.clip(np.floor(sv*6+by*.8), 0, 5).astype(int)]; im = np.where((yy >= hz)[..., None], se, im)
Image.fromarray(im.astype(np.uint8)).save(f'{OUT}/surface.png')

json.dump(manifest, open(os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'sprites.json'), 'w'))
if len(sys.argv) > 1:   # 預覽拼圖
    S = Image.new('RGBA', (1500, 1500), (30, 60, 80, 255)); x = y = rowh = 0
    for n, m in manifest.items():
        im = Image.open(f'{OUT}/{n}.png').convert('RGBA'); im = im.crop((0, 0, min(im.width, m['w']*(3 if m['w'] > 100 else 6)), im.height)).resize((min(im.width, m['w']*(3 if m['w'] > 100 else 6))*2, im.height*2), 0)
        if x+im.width > 1500: x = 0; y += rowh+6; rowh = 0
        S.paste(im, (x, y), im); x += im.width+10; rowh = max(rowh, im.height)
    S.save(sys.argv[1]+'/sprites.png')
    B = Image.new('RGBA', (288*3+20, 864))
    for i in (1, 2, 3):
        f = Image.open(f'{OUT}/bg{i}_far.png'); n = Image.open(f'{OUT}/bg{i}_near.png'); f.paste(n, (0, 0), n); B.paste(f, ((i-1)*298, 0))
    B.save(sys.argv[1]+'/bgs.png')
