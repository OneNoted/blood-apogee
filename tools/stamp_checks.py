import math
import tempfile
from pathlib import Path

from flight_checks import close, records
from verify import read, run


def crossing(frames, z):
    for a, b in zip(frames, frames[1:]):
        if a["z"] > z >= b["z"]:
            t = (a["z"] - z) / (a["z"] - b["z"])
            x = a["x"] * (1 - t) + b["x"] * t
            h = a["y"] * (1 - t) + b["y"] * t - 154
            radius = math.hypot(x, h)
            score = 0 if radius > 22 else math.floor(100.5 - 80 * (radius / 22) ** 2)
            return a["frame"] + t, x, h, score
    return 0, 0, 0, 0


def score(script, expected=None):
    board = read("stamps", 27, 0, script, "--json")
    frames = records(run("fly", 27, script, "--csv"))[:board["elapsed"] + 1]
    total = hits = next_gate = 0
    for i, z in enumerate([1200, 960, 720]):
        tick, side, high, points = crossing(frames, z)
        entry = board["entries"][i]
        assert entry["ring"]["centre"] == {"x": 0, "y": 154, "z": z}
        mark = entry["cut"]
        close(mark["tick"], tick)
        close(mark["side"], side)
        close(mark["high"], high)
        assert mark["points"] == points
        total += points
        hits += points > 0
        next_gate += tick > 0
    assert (total, hits, next_gate) == (board["points"], board["hits"], board["next"])
    if expected is not None:
        assert board["badge"] == expected
    return next_gate


def archive():
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "post.apg"
        run("save", path, 27, 0, "r75w780s170f320")
        before = path.read_bytes()
        log = run("resume", path, stdin="stamps\nback 620\nstamps\ntape\nquit\n")
        assert "3/3 collected   300 points   Gold" in log
        assert "2/3 collected" in log and "r75w609" in log
        assert path.read_bytes() == before


if __name__ == "__main__":
    count = sum(score(script, badge) for script, badge in [
        ("r35w780s170f320", 1), ("r50w780s170f260", 2), ("r75w780s170f320", 3),
        ("r140w780s170f470", 0), ("r75w430", 0), ("r100d5w640", 0),
        ("r75w360x410w470", 0), ("r80w425f80", 0), ("r10f60", 0),
    ])
    archive()
    print(f"Verified {count} swept ring crossings, all badge levels and a branch from a saved log.")
