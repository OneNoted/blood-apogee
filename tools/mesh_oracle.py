import math
import random

from verify import read, run


def chart(seed):
    points = []
    triangles = []
    pads = {}
    for line in run("mesh", seed).splitlines():
        key, *parts = line.split()
        if key == "v":
            points.append(tuple(map(int, parts)))
        elif key == "f":
            face = tuple(points[int(i) - 1] for i in parts)
            a, b, c = face
            u, v = b[0] - a[0], b[2] - a[2]
            s, t = c[0] - a[0], c[2] - a[2]
            normal_y = v * s - u * t
            assert normal_y in (1600, 4800 ** 2)
            triangles.append(face)
        elif key == "g":
            group, = parts
        elif key == "p":
            assert group not in pads
            pads[group] = points[int(parts[0]) - 1]
    assert len(points) == 121 ** 2 + 4 and len(triangles) == 28802
    assert len(pads) == 6 and all(y == 24 for x, y, z in points[-4:])
    for i, p in enumerate(read("pads", seed, "--json")["pads"]):
        assert pads[f"pad_{i}"] == (p["x"], p["y"], p["z"])
    return triangles


def area(p, a, b):
    return (p[0] - a[0]) * (b[2] - a[2]) - (p[2] - a[2]) * (b[0] - a[0])


def clip(face, p, q):
    a, b, c = face
    first, last = 0.0, 1.0
    d0, d1 = p[1], q[1]
    total = area(a, b, c)
    for vertex, u, v in ((a, b, c), (b, c, a), (c, a, b)):
        left, right = area(p, u, v), area(q, u, v)
        if max(left, right) < 0:
            return None
        if left < 0:
            first = max(first, left / (left - right))
        if right < 0:
            last = min(last, left / (left - right))
        if last < first:
            return None
        d0 -= vertex[1] * left / total
        d1 -= vertex[1] * right / total
    g0 = d0 + first * (d1 - d0)
    g1 = d0 + last * (d1 - d0)
    contact = math.inf
    if g0 <= 1e-8:
        contact = first
    elif g1 <= 1e-8:
        contact = last if g1 >= 0 else d0 / (d0 - d1)
    return min(g0, g1), contact


def compare(seed, mesh, p, q):
    low, impact = math.inf, math.inf
    for face in mesh:
        interval = clip(face, p, q)
        if interval:
            low = min(low, interval[0])
            impact = min(impact, interval[1])
    s = read("probe", seed, *p, *q)
    assert s["hit"] == math.isfinite(impact), (p, q, impact, s)
    assert abs(low - s["clearance"]) < 1e-6, (p, q, low, s)
    t = min(impact, 1)
    assert abs(s["t"] - t) < 1e-7, (p, q, impact, s)
    for axis, x, y in zip("xyz", p, q):
        assert abs(s["point"][axis] - (x + (y - x) * t)) < 1e-5
    return s["hit"]


def check():
    rng = random.Random(72)
    pairs = [
        ((0, 50, 0), (0, 0, 0)),
        ((0, 120, 1440), (0, 280, 480)),
        ((0, 150, 1440), (0, 120, 480)),
        ((2400, 1200, 2400), (-2400, 900, -2400)),
        ((-2400, 1100, 2400), (2400, -70, -2400)),
        ((-820, 360, -1320), (585, 430, -1560)),
        ((-2340, 600, 540), (2400, 600, 540)),
    ]
    for _ in range(10):
        p = (rng.randint(-2400, 2400), rng.randint(200, 980), rng.randint(-2400, 2400))
        q = (rng.randint(-2400, 2400), rng.randint(0, 550), rng.randint(-2400, 2400))
        pairs.append((p, q))
    hits = 0
    for seed in [0, 27, 65535]:
        mesh = chart(seed)
        for p, q in pairs:
            hits += compare(seed, mesh, p, q)
    assert 8 < hits < 45
    run("probe", 27, -2401, 150, 1440, 0, 120, 480, status=2)
    print(f"Clipped {len(pairs) * 3} tracks against three exported meshes. {hits} contacts and all clearances agree.")


if __name__ == "__main__":
    check()
