"""Check public workflow references, pinned samples and the editorial review queue."""

import argparse
import concurrent.futures
import datetime
import hashlib
import http.client
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVIEW_DAYS = 180
MAX_SAMPLE = 64 * 1024 * 1024


def inventory(document):
    targets = {s["url"].split("#")[0]: None for s in document["sources"]}
    for workflow in document["workflows"]:
        for sample in workflow.get("sampleData", []):
            targets[sample["url"]] = sample.get("sha256")
            if "imageProbe" in sample:
                targets[sample["imageProbe"]] = "jpeg"
    return targets


def review_queue(document, today):
    for section, field in (("sources", "accessed"), ("workflows", "reviewed")):
        for item in document[section]:
            age = (today - datetime.date.fromisoformat(item[field])).days
            if age < 0 or age >= REVIEW_DAYS:
                yield f"{section}/{item['id']} last reviewed {item[field]} ({age} days)"


def read_sample(stream, output=None):
    digest = hashlib.sha256()
    size = 0
    while chunk := stream.read(1024 * 128):
        size += len(chunk)
        if size > MAX_SAMPLE:
            raise ValueError("sample exceeds 64 MiB review limit")
        digest.update(chunk)
        if output:
            output.write(chunk)
    if not size:
        raise ValueError("empty sample")
    return digest.hexdigest()


def probe(url, digest):
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeDefence-evidence-check/1.0"})
    with urllib.request.urlopen(request, timeout=25) as response:
        if not response.url.startswith("https://"):
            raise ValueError("insecure redirect")
        if digest == "jpeg":
            if response.read(3) != b"\xff\xd8\xff":
                raise ValueError("expected JPEG sample")
        elif digest:
            if read_sample(response) != digest:
                raise ValueError("sample sha256 changed")
        elif not response.read(1024):
            raise ValueError("empty response")


def check(item):
    url, digest = item
    for attempt in range(3):
        try:
            probe(url, digest)
            return None
        except (OSError, ValueError, http.client.HTTPException) as exc:
            if attempt == 2 or isinstance(exc, ValueError) or getattr(exc, "code", 0) in (404, 410):
                return f"{url} — {exc}"
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    document = json.loads((ROOT / "data/workflows.json").read_text(encoding="utf-8"))
    targets = inventory(document)
    due = list(review_queue(document, datetime.date.today()))
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        failures = list(filter(None, pool.map(check, targets.items())))
    lines = ["## Workflow evidence", "",
             f"{len(targets)} distinct URLs, {sum(v == 'jpeg' for v in targets.values())} image probes, "
             f"{sum(len(v or '') == 64 for v in targets.values())} pinned files, "
             f"{len(failures)} failed checks, {len(due)} reviews due.",
             "", "A successful request only checks availability. Review the underlying claims separately.", ""]
    lines.extend(f"- {message}" for message in failures + due)
    report = "\n".join(lines) + "\n"
    if args.report:
        args.report.write_text(report, encoding="utf-8")
    print(report)
    return int(bool(failures or due))


if __name__ == "__main__":
    sys.exit(main())
