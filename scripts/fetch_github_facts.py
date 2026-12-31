"""Fetch repository facts from GitHub for every GitHub-hosted catalogue entry.

Writes data/github.json, which build_site_data.py merges into the catalogue.
The file is committed so that builds stay offline and reproducible; rerun this
script to refresh it.

Needs a token in GITHUB_TOKEN or GH_TOKEN, or a logged-in GitHub CLI.
"""

import argparse
import datetime
import json
import os
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from build_site_data import build_catalog, github_repo_key  # noqa: E402

BATCH = 50
FIELDS = """
  nameWithOwner
  stargazerCount
  pushedAt
  createdAt
  isArchived
  isFork
  licenseInfo { spdxId name }
  primaryLanguage { name }
  latestRelease { tagName publishedAt }
"""


def token() -> str:
    value = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if value:
        return value
    if shutil.which("gh"):
        result = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=False)
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
    raise SystemExit("Set GITHUB_TOKEN or GH_TOKEN, or log in with `gh auth login`.")


def graphql(query: str, auth: str) -> dict:
    request = urllib.request.Request(
        "https://api.github.com/graphql",
        data=json.dumps({"query": query}).encode("utf-8"),
        headers={"Authorization": f"Bearer {auth}", "User-Agent": "awesome-defense-catalogue"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch(keys: list[str], auth: str) -> tuple[dict[str, dict], list[str]]:
    repos: dict[str, dict] = {}
    missing: list[str] = []
    for start in range(0, len(keys), BATCH):
        batch = keys[start:start + BATCH]
        parts = []
        for index, key in enumerate(batch):
            owner, name = key.split("/", 1)
            parts.append(f"r{index}: repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{{FIELDS}}}")
        payload = graphql("query {\n" + "\n".join(parts) + "\n}", auth)
        for error in payload.get("errors", []):
            if error.get("type") != "NOT_FOUND":
                raise SystemExit(f"GitHub query failed: {error.get('type', 'unknown error')}")
        data = payload.get("data") or {}
        for index, key in enumerate(batch):
            repo = data.get(f"r{index}")
            if not repo:
                missing.append(key)
                continue
            release = repo.get("latestRelease")
            repos[key] = {
                "name": repo["nameWithOwner"],
                "stars": repo["stargazerCount"],
                "pushed": repo["pushedAt"][:10] if repo.get("pushedAt") else None,
                "created": repo["createdAt"][:10],
                "archived": repo["isArchived"],
                "fork": repo["isFork"],
                "license": (repo.get("licenseInfo") or {}).get("spdxId"),
                "language": (repo.get("primaryLanguage") or {}).get("name"),
                "release": {"tag": release["tagName"], "date": release["publishedAt"][:10]}
                if release and release.get("publishedAt") else None,
            }
        print(f"Fetched {min(start + BATCH, len(keys))}/{len(keys)}")
    return repos, missing


def changes(previous, repos, missing):
    """Separate decisions requiring review from routine snapshot changes."""
    alerts = [f"Unavailable: {key}" for key in missing]
    for key, repo in repos.items():
        before = previous.get(key, {})
        if key.lower() != repo["name"].lower():
            alerts.append(f"Moved: {key} to {repo['name']}")
        if repo["archived"] and not before.get("archived"):
            alerts.append(f"Newly archived: {key}")
        if before and before.get("license") != repo["license"]:
            alerts.append(f"Licence change: {key} ({before.get('license')} to {repo['license']})")
    return alerts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "data" / "github.json")
    parser.add_argument("--report", type=Path, help="Compare against the committed snapshot and flag changes")
    args = parser.parse_args()

    catalog = build_catalog(ROOT / "README.md", ROOT / "data" / "tags.json", ROOT / "data" / "workflows.json")
    keys = sorted({key for resource in catalog["resources"] if (key := github_repo_key(resource["url"]))})
    try:
        repos, missing = fetch(keys, token())
    except urllib.error.HTTPError as error:
        raise SystemExit(f"GitHub API error {error.code}: {error.read().decode('utf-8', 'replace')[:300]}")

    if args.report:
        previous = json.loads((ROOT / "data/github.json").read_text(encoding="utf-8"))["repos"]
        alerts = changes(previous, repos, missing)
        changed = sum(previous.get(key) != value for key, value in repos.items())
        lines = ["## GitHub metadata", "",
                 f"{len(repos)}/{len(keys)} available, {changed} changed records, {len(alerts)} alerts.", ""]
        lines.extend(f"- {alert}" for alert in alerts)
        args.report.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print("\n".join(lines))
        if alerts:
            raise SystemExit("Review flagged changes before refreshing the snapshot.")
    if missing:
        raise SystemExit("Missing GitHub repositories, kept the existing snapshot: " + ", ".join(missing))
    document = {
        "fetched": datetime.date.today().isoformat(),
        "source": "GitHub GraphQL API",
        "repos": dict(sorted(repos.items())),
        "missing": sorted(missing),
    }
    args.output.write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(repos)} repositories ({len(missing)} not found) to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
