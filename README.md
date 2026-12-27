# Crosswalk · Pedestrian detection across domains

Does local contrast enhancement help a pedestrian detector transfer between two image collections? Compare HOG + SVM and YOLOv8n on Penn–Fudan, then inspect the detections behind each score.

[Download ZIP](https://github.com/Fictus-Adeptus/Crosswalk/archive/refs/heads/main.zip) · [Results dashboard](docs/resultats.png) · [Dark theme](docs/nuit.png) · [Guide et protocole en français](docs/guide.fr.md)

![Crosswalk dashboard home with an illustrated pedestrian crossing](docs/accueil.png)

## Explore the results

**Extract the ZIP and double-click `Crosswalk.bat` on Windows**, or run `python server.py` from the project folder. Python 3.12 is recommended. The default dashboard runs offline with the Python standard library.

1. Open **Résultats** and switch between **Original** and **CLAHE**. Compare precision–recall curves or export all eight runs as CSV or JSON.
2. Open **Inspection** and change the threshold. The offline view draws the saved ground truth and predictions at the original image proportions. The slider changes the visible predictions only.
3. To see the photographs underneath the boxes, stop the server with Ctrl+C and launch **Crosswalk_images.bat**.

| Mode | Windows launcher | First run |
| --- | --- | --- |
| Results and annotation viewer | `Crosswalk.bat` | Python only |
| Photos and contrast processing | `Crosswalk_images.bat` | NumPy, OpenCV and Penn–Fudan images |
| Reproduce all eight runs | `Recalculer.bat` | Also installs CPU PyTorch, torchvision and Ultralytics and downloads YOLOv8n weights |

## What changed with contrast enhancement?

| Source → target | Detector | Original AP50 | CLAHE AP50 |
| --- | --- | ---: | ---: |
| Penn → Fudan | HOG + SVM | 0.3702 | 0.3555 |
| Penn → Fudan | YOLOv8n | 0.9537 | 0.9539 |
| Fudan → Penn | HOG + SVM | 0.3301 | 0.3362 |
| Fudan → Penn | YOLOv8n | 0.9745 | 0.9748 |

The effect on HOG changed direction across transfers. YOLOv8n AP50 changed by at most 0.0003 while its target recall decreased in both directions. These results describe a single fixed split. HOG was trained on the source set. YOLOv8n used COCO weights with source-only threshold calibration.

## Code and reproducibility

- [Experiment](experiment.py) splits the source data, calibrates thresholds and evaluates the untouched target domain. The [saved results](public/experiment/results.json) include predictions, curves and split IDs.
- [Dashboard](public/app.js) renders the curves and matches predictions to annotations at IoU ≥ 0.5. The [animated street](public/scene.js) is illustrative. No frontend build is needed.
- [Local server](server.py) uses port 8765 by default. Run `python server.py --port 8767` if busy. Test the dashboard data with `python -m unittest discover -s tests -v`. Three additional tests run when the image packages are installed.

<details>
<summary>Optional photo setup and experiment commands</summary>

From the project root with Python 3.12, create an environment. On Windows, activate it with `.venv/Scripts/Activate.ps1`. On Linux or macOS, use `source .venv/bin/activate`.

```sh
python -m venv .venv
# Activate the environment before continuing.
python -m pip install -r requirements.txt
python setup_data.py
python server.py
```

For the full CPU experiment on Windows or Linux, stop the server and run the following in the same environment.

```sh
python -m pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-experiment.txt
python setup_data.py --weights
python experiment.py
```

Use `python experiment.py --resume` to continue an interrupted run. The dashboard keeps its previous results until all eight conditions finish. For a smaller run with the photo dependencies alone, use `python experiment.py --method HOG+SVM --source Penn --output runs/penn`.

</details>

[Data preparation](setup_data.py) checks downloads against SHA-256 digests. The [Penn–Fudan dataset](https://www.cis.upenn.edu/~jshi/ped_html/) contains 170 images. The released masks include extra annotations, giving 423 instances compared with 345 in the initial study. Photographs and model weights are downloaded separately. See the [protocol and sources](docs/guide.fr.md) and [font licenses](public/fonts).
