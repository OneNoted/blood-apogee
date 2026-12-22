import csv
import io
import math
import struct
import tempfile
from pathlib import Path

from verify import read, run


OUTBOUND = "r50w780s170f260"
RETURN = OUTBOUND + "rd50d51s40w780s170f260"


def close(actual, expected):
    assert math.isclose(actual, expected, rel_tol=1e-8, abs_tol=1e-8), (actual, expected)


def records(text):
    return [{key: float(value) for key, value in row.items()} for row in csv.DictReader(io.StringIO(text))]


def check_flight(script):
    frames = records(run("fly", 27, script, "--csv"))
    dt = 1 / 50
    for a, b in zip(frames, frames[1:]):
        assert b["frame"] == a["frame"] + 1 and b["state"] == 1
        for axis in "xyz":
            close(b[axis], a[axis] + dt * (b["v" + axis] + a["v" + axis]) / 2)
        angle = b["heading"]
        close(math.sin(angle), math.sin(a["heading"] + b["yaw_rate"] * dt))
        close(math.cos(angle), math.cos(a["heading"] + b["yaw_rate"] * dt))
        forward = math.sin(angle), -math.cos(angle)
        right = math.cos(angle), math.sin(angle)
        dx, dz = b["vx"] - a["vx"], b["vz"] - a["vz"]
        close((dx * right[0] + dz * right[1]) / dt, 48 * math.sin(b["roll"]))
        u = a["vx"] * forward[0] + a["vz"] * forward[1]
        drag = 0 if int(b["input"]) & 2 else u * (0.092 + 0.0025 * abs(u))
        close((dx * forward[0] + dz * forward[1]) / dt + drag, 42 * math.sin(b["pitch"]))
        close((b["vy"] - a["vy"]) / dt + 9.81 + a["vy"] * (0.032 + 0.003 * abs(a["vy"])), b["collective"])
        close(b["metres"] - a["metres"], math.hypot(b["x"] - a["x"], b["z"] - a["z"]))
        cost = 0.76 + 0.24 * b["collective"] / 9.81
        cost += 0.54 * abs(b["pitch"]) + 0.13 * abs(b["roll"]) + 0.05 * abs(b["yaw_rate"])
        close(a["battery"] - b["battery"], dt * cost)
    return frames


def flights():
    straight = check_flight("r50w1500")
    banked = check_flight("r140wr200dw95wa130w87s108fx35")
    equilibrium = (math.sqrt(0.092 ** 2 + 4 * 0.0025 * 18) - 0.092) / 0.005
    assert abs(-straight[-1]["vz"] - equilibrium) < 0.001
    assert abs(straight[-1]["vx"]) < 1e-9 and abs(straight[-1]["vy"]) < 1e-8
    for seed in (0, 27, 752, 65535):
        for job, tape, stops in [(0, OUTBOUND, [1]), (1, RETURN, [1, 0])]:
            result = read("post", seed, job, tape, "--json")
            m = result["post"]
            assert m["result"] == 1 and m["delivered"] == len(stops)
            score = 250 * len(stops) + (m["job"]["limit"] - m["elapsed"]) // 25
            score += 100 * (m["elapsed"] <= m["job"]["par"])
            for index, pad in enumerate(stops):
                r = m["log"][index]
                assert r["pad"] == pad
                quality = math.floor(100 - 50 * r["offset"] / 46 - 25 * r["slide"] / 10 - 25 * r["sink"] / 4.5)
                assert r["quality"] == quality
                score += quality
            assert score == result["score"]
    losses = [(".3500", 3, 0), ("r50w350s150f650", 2, 2), ("r4200", 2, 5)]
    for script, end, state in losses:
        result = read("post", 27, 0, script, "--json")
        assert result["post"]["result"] == end and result["post"]["craft"]["state"] == state
        assert result["score"] == 0
    print(f"Checked {len(straight) + len(banked) - 2} physics ticks, eight contracts and three losses.")


def encode(seed, job, runs):
    header = struct.pack("<4sHBBH", b"APG1", seed, job, 0, sum(n for _, n in runs))
    body = b"".join(struct.pack("<BH", key, n) for key, n in runs)
    checksum = 1
    for octet in header + body:
        checksum = (257 * checksum + octet) % 65521
    return header + struct.pack("<H", checksum) + body


def files():
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        inbound = root / "inbound.apg"
        receipt = root / "receipt.apg"
        inbound.write_bytes(encode(27, 0, [(16, 50), (1, 780)]))
        assert run("load", inbound, "--tape").strip() == "r50w780"
        assert "526 points" in run("load", inbound, "s170f260")
        report = run("resume", inbound, stdin=f"s170f260\nsave {receipt}\nback 2\ntape\nquit\n")
        assert "r50w780s170f230" in report
        expected = encode(27, 0, [(16, 50), (1, 780), (2, 170), (32, 232)])
        assert receipt.read_bytes() == expected
        run("save", receipt, 3, 1, "r50", status=1)
        assert receipt.read_bytes() == expected
        assert read("load", receipt, "--json") == read("post", 27, 0, OUTBOUND, "--json")
        blank = root / "blank.apg"
        run("save", blank, 65535, 3, "")
        assert blank.read_bytes() == encode(65535, 3, [])
        for bad in [
            expected[:11], expected + b"x", expected[:-1] + b"\x01",
            encode(0, 255, []), encode(0, 0, [(3, 17)]), encode(0, 0, [(16, 0)]),
            encode(27, 0, [(16, 50), (1, 780), (2, 170), (32, 233)]),
        ]:
            inbound.write_bytes(bad)
            run("load", inbound, status=2)
        text = run("cockpit", 27, 0, stdin="r50\ndda2\ntape\nw780s170f260\ntape")
        assert "r50w780s170f232" in text
    print("Cross-process saves, independent file encoding, rewind, refusal to overwrite and damaged logs passed.")


if __name__ == "__main__":
    flights()
    files()
