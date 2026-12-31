# Repeat the sample checks

These are small software checks on published inputs. They do not establish field performance. The script downloads the two inputs, verifies each SHA-256 digest from `data/workflows.json` before parsing it, checks the results and discards its temporary output. It does not upload a log.

## Setup

Use a clean Python 3.13 environment. The reference run used 64-bit Windows and CPython 3.13.1 on 31 December 2026. These are tested versions, not minimum system requirements.

```sh
python -m venv .tmp/samples
```

Activate with `.tmp\samples\Scripts\Activate.ps1` in PowerShell or `. .tmp/samples/bin/activate` in a POSIX shell. Then run from the repository root.

```sh
python -m pip install pyulog==1.4.0 wntr==1.5.0 six==1.17.0
python scripts/reproduce_samples.py
```

If the files are already available, put them in one directory as `boat.ulg` and `Net1.inp` and run `python scripts/reproduce_samples.py --local PATH_TO_DIRECTORY`. The same digest checks apply. If a digest changes, stop and compare the upstream revision and output with the reviewed example. Never update the expected digest just to clear a failure.

## Battery series

[PX4 publishes a boat test log](https://docs.px4.io/v1.17/en/log/plotjuggler_log_analysis). The [pyulog commands](https://github.com/PX4/pyulog) let you reproduce the conversion manually.

```sh
ulog_info boat.ulg
ulog2csv -m battery_status -o csv boat.ulg
```

The inventory and `boat_battery_status_0.csv` both contained 2,480 data records. The script compares every timestamp in order with the parsed message stream. The first was 982197 and the last was 496592186. Do not count the header. The test covers conversion only. It does not exercise flight recording, Flight Review or battery diagnostics.

## Example pressure table

The input is [Net1 from WNTR 1.5.0](https://github.com/USEPA/WNTR/blob/1.5.0/examples/networks/Net1.inp). The first clean installation failed to import `six`, so the setup installs it explicitly.

```python
import wntr

model = wntr.network.WaterNetworkModel("Net1.inp")
simulation = wntr.sim.EpanetSimulator(model)
results = simulation.run_sim(version=2.2, convergence_error=True)
print(results.node["pressure"]["11"])
```

The [EPANET toolkit run through WNTR](https://github.com/USEPA/WNTR/blob/1.5.0/documentation/hydraulics.rst) returned 25 rows and 11 node columns. Time ran from 0 to 86,400 seconds in increments of 3,600 seconds. The script checks finite values at junction 11 and compares the endpoints with 83.8902 and 82.6326 using an absolute tolerance of 0.001 in the returned table. The example uses the model as distributed. It provides no calibration against a physical network.

## Other recipes

The OpenAerialMap coverage service returned a PNG at zoom 0. This only checks access to the coverage grid. Opening the layer in QGIS, evaluating map alignment, processing the full drone photo sets and exercising the radio and server recipes require separate checks. The weekly monitor checks a representative JPEG from each photo set and the dataset landing pages. It cannot assess reconstruction quality or completeness.
