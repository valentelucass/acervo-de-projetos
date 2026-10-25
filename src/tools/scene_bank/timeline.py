"""Amostras temporais vinculadas aos PTS e visualização local, sem serviços externos."""

from bisect import bisect_right
import csv
from fractions import Fraction
import json
from pathlib import Path

from .common import SceneBankError, timecode
from .detection import frame_seconds


def plan_samples(scenes, technical, timestamps, interval):
    """Captura o quadro exibido em cada instante da grade, mais as bordas de cada tomada."""
    tick = Fraction(technical["time_base"])
    step = Fraction(str(interval))
    for scene in scenes:
        start, end = scene["start_frame"], scene["end_frame_exclusive"]
        chosen = {start: {"inicio"}, end - 1: {"fim"}}
        if start == end - 1:
            chosen[start] = {"inicio", "fim"}
        first_time = (timestamps[start] - timestamps[0]) * tick
        end_time = ((timestamps[end] - timestamps[0]) * tick if end < len(timestamps)
                    else (timestamps[-1] - timestamps[0]) * tick + 1 / Fraction(technical["frame_rate"]))
        multiple = -(-first_time // step)
        while multiple * step < end_time:
            target = timestamps[0] + multiple * step / tick
            index = max(start, min(end - 1, bisect_right(timestamps, target) - 1))
            chosen.setdefault(index, set()).add("intervalo")
            # Em intervalos menores que um quadro, avance à próxima exposição.
            next_time = ((timestamps[index + 1] - timestamps[0]) * tick
                         if index + 1 < len(timestamps) else end_time)
            multiple = max(multiple + 1, -(-next_time // step))
        scene["samples"] = []
        for index, roles in sorted(chosen.items()):
            seconds = frame_seconds(index, technical, timestamps)
            scene["samples"].append({
                "frame": index, "seconds": seconds, "timecode": timecode(seconds),
                "scene_seconds": seconds - scene["start_seconds"], "roles": sorted(roles),
                "image_path": f"sequencias/{scene['id']}/quadro_{index:08}.jpg",
                "export_status": "pendente", "error": None,
            })


def write_timeline(run_dir: Path, manifest: dict):
    if manifest.get("parameters", {}).get("sample_interval_seconds") is None:
        return
    with (run_dir / "sequencia.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=["scene_id", "frame", "seconds", "timecode",
                                                "scene_seconds", "roles", "image_path", "export_status", "error"])
        writer.writeheader()
        for scene in manifest["scenes"]:
            for sample in scene.get("samples", []):
                writer.writerow(dict(sample, scene_id=scene["id"], roles=",".join(sample["roles"])))
    data = {
        "status": manifest["status"],
        "interval": manifest["parameters"]["sample_interval_seconds"],
        "source": manifest["source"].get("relative_path"),
        "scenes": [dict(id=s["id"], start=s["start_seconds"], end=s["end_seconds"],
                        samples=[p for p in s.get("samples", []) if p["export_status"] == "concluido"])
                   for s in manifest["scenes"]],
    }
    # Impede que dados da origem encerrem o elemento script.
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c").replace("&", "\\u0026")
    template = Path(__file__).with_name("visualizador.html").read_text(encoding="utf-8")
    (run_dir / "visualizador.html").write_text(template.replace("__SCENE_DATA__", payload), encoding="utf-8")


def verify_samples(run_dir: Path, manifest: dict):
    if manifest.get("parameters", {}).get("sample_interval_seconds") is None:
        return
    expected = set()
    for scene in manifest["scenes"]:
        samples = scene.get("samples", [])
        if not samples or any(s["export_status"] != "concluido" for s in samples):
            raise SceneBankError(f"Sequência incompleta em {scene['id']}.")
        expected.update(s["image_path"] for s in samples)
    actual = {p.relative_to(run_dir).as_posix() for p in (run_dir / "sequencias").glob("*/*.jpg")}
    if actual != expected:
        raise SceneBankError("Contagem de imagens das sequências inconsistente.")
    for name in ("sequencia.csv", "visualizador.html"):
        if not (run_dir / name).is_file():
            raise SceneBankError(f"Saída obrigatória ausente: {name}.")
