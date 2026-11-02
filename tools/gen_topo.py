#!/usr/bin/env python3
"""Topographic contour art, lifted from the truck wrap motif.

Writes:
  assets/topo-hero.svg   wide contour field for the hero (paths animate in)
  assets/topo-tile.svg   seamless tile for section backgrounds
  assets/valley.svg      Phoenix-metro terrain (real mountain positions) for the map
"""
import os, json
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), "..", "assets")


def fnoise(w, h, beta, seed):
    rng = np.random.default_rng(seed)
    wn = rng.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None] * h
    fx = np.fft.fftfreq(w)[None, :] * w
    f = np.sqrt(fx * fx + fy * fy); f[0, 0] = 1
    a = 1 / f ** (beta / 2); a[0, 0] = 0
    o = np.real(np.fft.ifft2(np.fft.fft2(wn) * a))
    return (o - o.min()) / (o.max() - o.min())


def march(F, level):
    """Marching squares -> list of polylines (grid coords)."""
    h, w = F.shape
    segs = []
    for y in range(h - 1):
        r0, r1 = F[y], F[y + 1]
        for x in range(w - 1):
            a, b, c, d = r0[x], r0[x + 1], r1[x + 1], r1[x]
            idx = (a > level) | ((b > level) << 1) | ((c > level) << 2) | ((d > level) << 3)
            if idx == 0 or idx == 15:
                continue

            def lerp(p, q, vp, vq):
                t = (level - vp) / (vq - vp)
                return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            T = lerp((x, y), (x + 1, y), a, b)
            R = lerp((x + 1, y), (x + 1, y + 1), b, c)
            B = lerp((x, y + 1), (x + 1, y + 1), d, c)
            L = lerp((x, y), (x, y + 1), a, d)
            table = {1: [(L, T)], 2: [(T, R)], 3: [(L, R)], 4: [(R, B)], 5: [(L, T), (R, B)],
                     6: [(T, B)], 7: [(L, B)], 8: [(B, L)], 9: [(B, T)], 10: [(T, R), (B, L)],
                     11: [(B, R)], 12: [(R, L)], 13: [(R, T)], 14: [(T, L)]}
            segs.extend(table[int(idx)])
    # chain segments
    def key(p):
        return (round(p[0], 4), round(p[1], 4))
    adj = {}
    for i, (p, q) in enumerate(segs):
        adj.setdefault(key(p), []).append((i, 1))
        adj.setdefault(key(q), []).append((i, 0))
    used = [False] * len(segs)
    lines = []
    for i in range(len(segs)):
        if used[i]:
            continue
        used[i] = True
        p, q = segs[i]
        line = [p, q]
        for direction in (1, 0):
            while True:
                end = line[-1] if direction else line[0]
                nxt = None
                for j, which in adj.get(key(end), []):
                    if not used[j]:
                        nxt = (j, which)
                        break
                if nxt is None:
                    break
                j, which = nxt
                used[j] = True
                pt = segs[j][which]
                if direction:
                    line.append(pt)
                else:
                    line.insert(0, pt)
        lines.append(line)
    return lines


def to_path(line, sx, sy, ox=0, oy=0, step=1):
    pts = line[::step] if len(line) > 6 else line
    if line[-1] != pts[-1]:
        pts = pts + [line[-1]]
    P = [(ox + x * sx, oy + y * sy) for x, y in pts]
    if len(P) < 3:
        return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in P)
    d = [f"M{P[0][0]:.0f},{P[0][1]:.0f}"]
    for i in range(len(P) - 1):  # Catmull-Rom -> cubic Bezier
        p0 = P[i - 1] if i > 0 else P[i]
        p1, p2 = P[i], P[i + 1]
        p3 = P[i + 2] if i + 2 < len(P) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d.append(f"C{c1[0]:.0f} {c1[1]:.0f} {c2[0]:.0f} {c2[1]:.0f} {p2[0]:.0f} {p2[1]:.0f}")
    return "".join(d)


def plen(line):
    a = np.array(line)
    return float(np.sum(np.linalg.norm(np.diff(a, axis=0), axis=1))) if len(a) > 1 else 0


# ---------------------------------------------------------------- hero field
W, H = 160, 100
F = fnoise(W, H, 4.8, 5)
paths = []
for i, lv in enumerate(np.linspace(0.08, 0.95, 22)):
    for ln in march(F, lv):
        if plen(ln) < 10:
            continue
        paths.append((i, to_path(ln, 10, 10, step=3)))
svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1590 990" preserveAspectRatio="xMidYMid slice">']
for i, d in paths:
    cls = "t-major" if i % 5 == 0 else "t-minor"
    svg.append(f'<path class="{cls}" d="{d}"/>')
svg.append("</svg>")
open(os.path.join(OUT, "topo-hero.svg"), "w").write("\n".join(svg))
print("hero paths", len(paths))

# ---------------------------------------------------------------- seamless tile
N = 96
F = fnoise(N, N, 4.6, 11)
# pad periodically so contours cross the tile edges cleanly
P = np.pad(F, 2, mode="wrap")
tile = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 960" width="960" height="960">',
        '<g fill="none" stroke="#7DC243" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">']
for lv in np.linspace(0.06, 0.94, 16):
    for ln in march(P, lv):
        if plen(ln) < 3:
            continue
        tile.append(f'<path d="{to_path(ln, 10, 10, -20, -20, step=3)}"/>')
tile.append("</g></svg>")
open(os.path.join(OUT, "topo-tile.svg"), "w").write("\n".join(tile))
print("tile written")

# ---------------------------------------------------------------- Valley map
LON0, LON1, LAT0, LAT1 = -112.72, -111.42, 33.12, 33.95
MW = 1200
KX = MW / (LON1 - LON0)
KY = KX / np.cos(np.radians(33.5))
MH = int((LAT1 - LAT0) * KY)


def proj(lat, lon):
    return ((lon - LON0) * KX, (LAT1 - lat) * KY)


# approximate centres + rough sizes of the ranges that ring the Valley
ranges = [  # lat, lon, sigma_x(deg), sigma_y(deg), height, angle
    (33.335, -112.06, 0.10, 0.025, 1.0, -0.15),   # South Mountain
    (33.515, -111.963, 0.018, 0.010, 0.75, 0),     # Camelback
    (33.56, -112.03, 0.05, 0.04, 0.7, 0.5),       # Phoenix Mountains
    (33.69, -111.80, 0.05, 0.10, 1.0, 0.3),       # McDowell Mountains
    (33.58, -112.56, 0.07, 0.13, 1.1, 0.1),       # White Tank Mountains
    (33.26, -112.33, 0.10, 0.06, 0.9, -0.4),      # Sierra Estrella
    (33.42, -111.45, 0.10, 0.10, 1.2, 0),         # Superstitions (east edge)
    (33.48, -111.62, 0.05, 0.06, 0.8, 0),         # Usery
    (33.86, -112.20, 0.15, 0.06, 0.8, 0),         # north hills (Anthem)
    (33.82, -111.75, 0.12, 0.08, 0.7, 0),         # Tonto foothills
    (33.18, -111.58, 0.04, 0.04, 0.6, 0),         # San Tan
]
gw, gh = 150, int(150 * MH / MW)
xs = np.linspace(LON0, LON1, gw)
ys = np.linspace(LAT1, LAT0, gh)
LON, LAT = np.meshgrid(xs, ys)
Z = np.zeros_like(LON)
for la, lo, sx, sy, hgt, ang in ranges:
    dx, dy = LON - lo, LAT - la
    u = dx * np.cos(ang) + dy * np.sin(ang)
    v = -dx * np.sin(ang) + dy * np.cos(ang)
    Z += hgt * np.exp(-(u * u / (2 * sx * sx) + v * v / (2 * sy * sy)))
Z += (fnoise(gw, gh, 3.8, 21) - 0.5) * 0.10
mpaths = []
sx, sy = MW / (gw - 1), MH / (gh - 1)
for i, lv in enumerate(np.linspace(0.2, 1.15, 10)):
    for ln in march(Z, lv):
        if plen(ln) < 4:
            continue
        mpaths.append((i, to_path(ln, sx, sy, step=2)))
river = [(33.55, -111.62), (33.47, -111.78), (33.445, -111.86), (33.432, -111.93), (33.425, -112.0),
         (33.41, -112.08), (33.40, -112.17), (33.39, -112.25), (33.38, -112.32), (33.36, -112.45),
         (33.35, -112.6), (33.33, -112.72)]
rv = [proj(a, b) for a, b in river]
rd = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in rv)
cities = [("Phoenix", 33.448, -112.074), ("Glendale", 33.538, -112.186), ("Peoria", 33.580, -112.237),
          ("Surprise", 33.630, -112.368), ("El Mirage", 33.613, -112.324), ("Sun City", 33.597, -112.272),
          ("Avondale", 33.435, -112.300), ("Goodyear", 33.385, -112.385), ("Buckeye", 33.370, -112.584),
          ("Tolleson", 33.450, -112.240), ("Litchfield Park", 33.493, -112.358), ("Laveen", 33.363, -112.170),
          ("Scottsdale", 33.494, -111.926), ("Paradise Valley", 33.540, -111.960), ("Tempe", 33.425, -111.940),
          ("Mesa", 33.415, -111.831), ("Chandler", 33.306, -111.841), ("Gilbert", 33.353, -111.789),
          ("Queen Creek", 33.249, -111.634), ("Ahwatukee", 33.320, -111.985), ("Cave Creek", 33.833, -111.951),
          ("Fountain Hills", 33.612, -111.717), ("Anthem", 33.867, -112.146), ("Apache Junction", 33.415, -111.549),
          ("San Tan Valley", 33.191, -111.528)]
cj = [{"n": n, "x": round(proj(a, b)[0], 1), "y": round(proj(a, b)[1], 1)} for n, a, b in cities]
data = {"w": MW, "h": MH, "contours": [{"i": i, "d": d} for i, d in mpaths], "river": rd, "cities": cj}
open(os.path.join(OUT, "valley.json"), "w").write(json.dumps(data, separators=(",", ":")))
print("valley", MW, MH, len(mpaths))
