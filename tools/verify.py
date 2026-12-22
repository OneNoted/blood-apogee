import json
import subprocess


def run(*args, stdin="", status=0):
    result = subprocess.run(
        ["transfusion", "run", "--", *map(str, args)],
        input=stdin, text=True, capture_output=True, timeout=25,
    )
    assert result.returncode == status, (args, result.stderr, result.returncode)
    if status:
        assert result.stderr.strip()
    return result.stdout


def read(*args):
    return json.loads(run(*args))
