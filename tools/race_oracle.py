import math
import tempfile
from pathlib import Path

from flight_checks import OUTBOUND, records
from stamp_checks import crossing
from verify import read, run


CENTRED = "r75w780s170f320"


def timings(script):
    frames = records(run("fly", 27, script, "--csv"))
    splits = []
    points = 0
    for z in [1200, 960, 720]:
        tick, _, _, award = crossing(frames, z)
        if tick == 0:
            break
        points += award
        splits.append((math.floor(20 * tick + 0.5), points))
    for before, after in zip(frames, frames[1:]):
        if before["state"] == 1 and after["state"] == 0:
            if math.hypot(after["x"], after["z"] - 480) <= 46:
                splits.append((int(20 * after["frame"]), points))
                break
    return splits


def compare(script, rival, verdict):
    left = timings(script)
    right = timings(rival)
    assert len(right) == 4
    race = read("race", 27, 0, script, rival, "--json")
    assert race["verdict"] == verdict, race
    marks = race["marks"]
    assert len(marks) == len(left), race
    previous = 0
    for i, ((p, a), (q, b)) in enumerate(zip(left, right)):
        assert marks[i] == {
            "leg": 1, "gate": i + 1, "pilot_ms": p, "rival_ms": q, "gap_ms": p - q,
            "sector_ms": p - q - previous, "stamps": a - b,
        }, (marks[i], p, q, previous, a, b)
        previous = p - q
    assert sum(m["sector_ms"] for m in marks) == previous
    return len(marks)


def logs():
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / name for name in ["swift.apg", "precise.apg", "lost.apg"]]
        for path, script in zip(paths, [OUTBOUND, CENTRED, "r50w350s150f650"]):
            run("save", path, 27, 0, script)
        quick, high, lost = [f"@{path}" for path in paths]
        before = [path.read_bytes() for path in paths]
        expected = read("race", 27, 0, OUTBOUND, CENTRED, "--json")
        for a, b in [(quick, high), (OUTBOUND, high), (quick, CENTRED)]:
            assert read("race", 27, 0, a, b, "--json") == expected
        assert read("race", 27, 0, lost, quick, "--json")["verdict"] == 4
        run("race", 27, 0, quick, lost, status=2)
        run("race", 27, 0, quick, "r50", status=2)
        run("race", 27, 0, quick, high, "--csv", status=2)
        run("race", 28, 0, "director", quick, status=2)
        run("race", 27, 1, quick, "director", status=2)
        assert before == [path.read_bytes() for path in paths]


if __name__ == "__main__":
    director = run("director", 27, 0, "--tape").strip()
    count = sum(compare(*args) for args in [
        (OUTBOUND, CENTRED, 1), (CENTRED, OUTBOUND, 2), (OUTBOUND, OUTBOUND, 3),
        ("r35w780s170f320", OUTBOUND, 1), ("r140w780s170f470", CENTRED, 2),
        ("r50w350s150f650", CENTRED, 4), ("r75w430", CENTRED, 0),
        ("r100d5w640", CENTRED, 0), (director, OUTBOUND, 1),
    ])
    report = read("race", 27, 0, "director", OUTBOUND, "--json")
    assert report == read("race", 27, 0, director, OUTBOUND, "--json")
    assert report["marks"][2]["gap_ms"] > 0 > report["marks"][3]["gap_ms"]
    logs()
    print(f"Verified {count} race splits from raw telemetry, an overtake on final and two-log interchange.")
