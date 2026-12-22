from itertools import pairwise
from math import isclose

from mesh_oracle import chart
from verify import read


def crop(vertices, axis, sign, offset):
    if not vertices:
        return []
    output = []
    a = vertices[-1]
    d = sign * (a[axis] - offset)
    for b in vertices:
        e = sign * (b[axis] - offset)
        if (d >= 0) != (e >= 0):
            t = d / (d - e)
            output.append(tuple(x + (y - x) * t for x, y in zip(a, b)))
        if e >= 0:
            output.append(b)
        a, d = b, e
    return output


def verify(mesh, r):
    x, z = r["origin"]["x"], r["origin"]["z"]
    dx, dz = r["dx"], r["dz"]
    n, step = r["steps"], r["stride"]
    assert n <= 64 and step <= 120 and r["width"] == 25
    along = [i * step for i in range(n + 1)]
    ground = [0] * n
    for face in mesh:
        poly = [
            ((u - x) * dx + (w - z) * dz, (w - z) * dx - (u - x) * dz, y)
            for u, y, w in face
        ]
        poly = crop(crop(poly, 1, 1, -25), 1, -1, 25)
        if not poly:
            continue
        for i, (start, end) in enumerate(pairwise(along)):
            strip = crop(crop(poly, 0, 1, start), 0, -1, end)
            if strip:
                ground[i] = max(ground[i], max(p[2] for p in strip))
    base = min(r["origin"]["y"], r["goal"]["y"])
    floor = [max(base, *ground[max(i-1, 0):i+1]) for i in range(n + 1)]
    assert isclose(max(ground), r["peak"])
    for i, x in enumerate(along):
        altitude = max(
            h + 42 - max(0.135 * (x - target), 0.205 * (target - x))
            for h, target in zip(floor, along)
        )
        assert isclose(r["floor"][i], floor[i])
        assert isclose(r["level"][i], altitude)
    return n


if __name__ == "__main__":
    total = 0
    for seed in [27, 412, 65535]:
        mesh = chart(seed)
        for start, end in [(0, 1), (2, 5), (5, 4), (4, 3), (3, 0)]:
            total += verify(mesh, read("route", seed, start, end, "--json"))
    print(f"Verified the highest points of {total} strips by polygon clipping and checked every altitude constraint.")
