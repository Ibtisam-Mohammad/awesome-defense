"""Re-run the two bounded public examples. Requires the packages in docs/reproduction.md."""

import argparse
import csv
import json
import math
import tempfile
import urllib.request
from pathlib import Path

from check_evidence import ROOT, read_sample


def verify(condition, message):
    if not condition:
        raise ValueError(message)


def materialise(sample, target, local):
    source = local.open("rb") if local else urllib.request.urlopen(sample["url"], timeout=90)
    with source, target.open("wb") as output:
        digest = read_sample(source, output)
    verify(digest == sample["sha256"], f"Unexpected input for {sample['title']}")


def battery(path):
    from pyulog import ULog
    from pyulog.ulog2csv import convert_ulog2csv

    log = ULog(str(path), ["battery_status"])
    expected = log.get_dataset("battery_status", 0).data["timestamp"]
    convert_ulog2csv(str(path), "battery_status", str(path.parent), ",", None, None)
    with path.with_name("boat_battery_status_0.csv").open(encoding="utf-8", newline="") as stream:
        rows = csv.DictReader(stream)
        verify(rows.fieldnames[0] == "timestamp", "Missing timestamp column")
        timestamps = [int(row["timestamp"]) for row in rows]
    verify(timestamps == expected.tolist(), "Timestamps differ from ULog")
    verify(len(timestamps) == 2480 and timestamps[0] == 982197 and timestamps[-1] == 496592186,
           "Unexpected battery series")
    print(f"PX4 battery_status[0]: {len(timestamps)} matching timestamps")


def hydraulics(path):
    import wntr

    model = wntr.network.WaterNetworkModel(str(path))
    sim = wntr.sim.EpanetSimulator(model)
    results = sim.run_sim(file_prefix=str(path.parent / "simulation"), version=2.2, convergence_error=True)
    pressure = results.node["pressure"]
    verify(pressure.shape == (25, 11) and list(pressure.index) == list(range(0, 86401, 3600)),
           "Unexpected pressure table")
    series = pressure["11"]
    verify(all(math.isfinite(x) for x in series), "Non-finite result for junction 11")
    for t, value in [(0, 83.8902), (86400, 82.6326)]:
        verify(math.isclose(series[t], value, abs_tol=0.001), f"Unexpected result at {t} seconds")
    print(f"EPANET: {pressure.shape}, junction 11 from {series[0]:.4f} to {series[86400]:.4f}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", type=Path, help="Directory containing boat.ulg and Net1.inp")
    args = parser.parse_args()
    data = json.loads((ROOT / "data/workflows.json").read_text(encoding="utf-8"))
    workflows = {item["id"]: item for item in data["workflows"]}
    with tempfile.TemporaryDirectory() as folder:
        for key, name, run in [("px4-battery-csv", "boat.ulg", battery),
                               ("wntr-net1-pressure", "Net1.inp", hydraulics)]:
            path = Path(folder) / name
            materialise(workflows[key]["sampleData"][0], path, args.local / name if args.local else None)
            run(path)


if __name__ == "__main__":
    main()
