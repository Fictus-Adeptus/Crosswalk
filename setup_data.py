"""Télécharge les ressources de recherche depuis leurs distributeurs officiels."""

import argparse
import hashlib
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
DATA_URL = "https://www.cis.upenn.edu/~jshi/ped_html/PennFudanPed.zip"
WEIGHTS_URL = "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt"
DATA_SHA256 = "9095a9613c95586f1c7f2a327d454833d16e0f5e17e5f83d35027ffd315b48e2"
WEIGHTS_SHA256 = "f59b3d833e2ff32e194b5bb8e08d211dc7c5bdf144b90d2c8412c47ccfc83b36"


def sha256(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def download(url, destination, expected):
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".part")
    print(f"Téléchargement : {destination.name}", flush=True)
    with urlopen(url, timeout=45) as response, temporary.open("wb") as stream:
        copyfileobj(response, stream)
    if sha256(temporary) != expected:
        temporary.unlink()
        raise ValueError(f"Contrôle SHA-256 échoué : {destination.name}")
    temporary.replace(destination)


def prepare(*, include_weights=False):
    data = ROOT / "data" / "PennFudanPed"

    def complete():
        images = {(path.stem) for path in (data / "PNGImages").glob("*.png")}
        masks = {path.stem.removesuffix("_mask") for path in (data / "PedMasks").glob("*_mask.png")}
        return len(images) == 170 and images == masks

    if not complete():
        archive = ROOT / "data" / "PennFudanPed.zip"
        if not archive.exists() or sha256(archive) != DATA_SHA256:
            download(DATA_URL, archive, DATA_SHA256)
        with ZipFile(archive) as source:
            root = archive.parent.resolve()
            for entry in source.infolist():
                if not (root / entry.filename).resolve().is_relative_to(root):
                    raise ValueError("Chemin inattendu dans l’archive.")
            source.extractall(root)
        if not complete():
            raise ValueError("Données incomplètes après extraction.")
        archive.unlink()
    if include_weights:
        weights = ROOT / "weights" / "yolov8n.pt"
        if not weights.is_file() or sha256(weights) != WEIGHTS_SHA256:
            download(WEIGHTS_URL, weights, WEIGHTS_SHA256)
    print("Ressources prêtes.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--weights", action="store_true", help="Télécharger aussi YOLOv8n pour le recalcul."
    )
    prepare(include_weights=parser.parse_args().weights)
