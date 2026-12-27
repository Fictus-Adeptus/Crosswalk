"""Reconstitue les visualisations à partir des résultats et images officiels."""

import json

from experiment import ROOT, read_samples, save_example


def rebuild():
    output = ROOT / "public" / "experiment"
    results = json.loads((output / "results.json").read_text(encoding="utf-8"))
    samples = read_samples(ROOT / "data" / "PennFudanPed")
    by_id = {s["id"]: s for rows in samples.values() for s in rows}
    (output / "overlays").mkdir(exist_ok=True)
    for run in results["runs"]:
        for evaluation in run["evaluations"].values():
            for example in evaluation["examples"]:
                path = output / example["overlay"]
                if not path.exists():
                    save_example(
                        by_id[example["id"]],
                        example["predictions"],
                        run["params"]["threshold"],
                        path,
                    )


if __name__ == "__main__":
    rebuild()
