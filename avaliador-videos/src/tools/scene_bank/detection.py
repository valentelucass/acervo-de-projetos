"""Verificação temporal completa e AdaptiveDetector sobre quadros consecutivos."""

from __future__ import annotations

from array import array
from fractions import Fraction
import json
import logging
import math
from pathlib import Path
import subprocess
import tempfile

from .common import Progress, SceneBankError, command, subprocess_options, timecode


def fraction(value: str | None, name: str) -> Fraction:
    try:
        result = Fraction(value or "0")
        if result <= 0:
            raise ValueError()
        return result
    except (ValueError, ZeroDivisionError) as exc:
        raise SceneBankError(f"Não foi possível determinar {name} na origem.") from exc


def probe_video(path: Path, ffprobe: str, logger: logging.Logger, timestamps: array) -> dict:
    result = command([ffprobe, "-v", "error", "-show_streams", "-show_format",
                      "-of", "json", str(path)], timeout=60)
    if result.returncode or result.stderr.strip():
        raise SceneBankError(f"ffprobe não conseguiu ler a origem: {result.stderr.strip()}")
    data = json.loads(result.stdout)
    streams = [item for item in data.get("streams", []) if item.get("codec_type") == "video"]
    if not streams or streams[0].get("disposition", {}).get("attached_pic"):
        raise SceneBankError("Arquivo sem uma faixa de vídeo decodificável (uma capa não é um vídeo).")
    stream = streams[0]
    fps = fraction(stream.get("r_frame_rate"), "a taxa de quadros")
    tick = fraction(stream.get("time_base"), "a base temporal")
    width, height = stream.get("width", 0), stream.get("height", 0)
    if not width or not height:
        raise SceneBankError("Dimensões de vídeo ausentes ou inválidas.")
    if stream.get("sample_aspect_ratio") not in (None, "N/A", "0:1", "1:1"):
        raise SceneBankError("Vídeo anamórfico (pixels não quadrados) não é suportado nesta versão; nenhuma correção silenciosa foi aplicada.")
    rotation = float(stream.get("tags", {}).get("rotate", 0))
    for side in stream.get("side_data_list", []):
        rotation = float(side.get("rotation", rotation))
    if rotation % 360:
        raise SceneBankError("Vídeo com rotação em metadados não é suportado nesta versão; forneça uma origem com orientação já aplicada.")
    if stream.get("color_transfer") in ("smpte2084", "arib-std-b67"):
        raise SceneBankError("Vídeo HDR não é suportado na exportação JPG SDR; forneça uma versão SDR para preservar as cores.")
    # Limita tolerância a uma pequena fração de quadro, inclusive em contêineres
    # que quantizam PTS em milissegundos (ex.: 30000/1001 fps em Matroska).
    period = 1 / fps
    tolerance = max(min(tick * 2, period / 10), Fraction(1, 1_000_000))
    if tolerance > period / 4:
        raise SceneBankError("Base temporal muito grosseira para verificar os índices com segurança.")
    progress = Progress(logger, "Verificação de quadros/tempos")
    count, first, previous, last = 0, None, None, None
    max_error = Fraction(0)
    args = [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_frames",
            "-show_entries", "frame=best_effort_timestamp,width,height",
            "-of", "compact=p=0:nk=0", str(path)]
    # stderr em arquivo evita deadlock e RAM crescente quando há muitos erros.
    with tempfile.TemporaryFile(mode="w+b") as errors:
        process = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=errors,
                                   text=True, encoding="utf-8", errors="replace",
                                   **subprocess_options())
        try:
            assert process.stdout is not None
            for line in process.stdout:
                fields = dict(item.split("=", 1) for item in line.strip().split("|") if "=" in item)
                if "width" not in fields:
                    continue  # Uma linha de side-data não representa outro quadro.
                if (int(fields["width"]), int(fields["height"])) != (width, height):
                    raise SceneBankError("As dimensões mudam dentro do vídeo; formato não suportado.")
                try:
                    pts_ticks = int(fields["best_effort_timestamp"])
                    pts = pts_ticks * tick
                except (KeyError, ValueError) as exc:
                    raise SceneBankError("Há quadros sem timestamps; não é possível garantir a sincronização.") from exc
                if first is None:
                    first = pts
                error = abs(pts - first - count * period)
                max_error = max(max_error, error)
                if previous is not None and (pts <= previous or error > tolerance):
                    raise SceneBankError("Taxa variável (VFR), lacuna ou timestamps inconsistentes detectados. "
                                         "Esta versão aceita CFR verificado e não converte fps automaticamente.")
                previous = last = pts
                timestamps.append(pts_ticks)
                count += 1
                progress.update(count)
            code = process.wait()
            errors.seek(0)
            details = errors.read(12000).decode("utf-8", "replace").strip()
            if code or details:
                raise SceneBankError(f"Falha de decodificação na verificação integral: {details or code}")
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
            if process.stdout:
                process.stdout.close()
    if not count:
        raise SceneBankError("Nenhum quadro pôde ser decodificado.")
    duration = last - first + period
    declared_frames = stream.get("nb_frames")
    if declared_frames not in (None, "N/A", "0") and int(declared_frames) != count:
        raise SceneBankError(f"Decodificação incompleta: {count} quadros lidos; a origem declara {declared_frames}.")
    declared_duration = stream.get("duration")
    # O contêiner pode durar mais por causa do áudio; preferimos a faixa de vídeo.
    if declared_duration in (None, "N/A") and len(data.get("streams", [])) == 1:
        declared_duration = data.get("format", {}).get("duration")
    if declared_duration not in (None, "N/A") and abs(Fraction(declared_duration) - duration) > period + tolerance:
        raise SceneBankError("Duração declarada e quadros decodificados divergem; o resultado não será marcado como completo.")
    progress.update(count, count, final=True)
    return {"codec": stream.get("codec_name"), "width": width, "height": height,
            "pixel_format": stream.get("pix_fmt"), "sample_aspect_ratio": stream.get("sample_aspect_ratio"),
            "color_space": stream.get("color_space"), "color_transfer": stream.get("color_transfer"),
            "color_primaries": stream.get("color_primaries"), "frame_rate": str(fps),
            "fps": float(fps), "reported_average_frame_rate": stream.get("avg_frame_rate"),
            "time_base": str(tick), "frame_count": count, "duration_seconds": float(duration),
            "declared_video_duration": stream.get("duration"),
            "container_duration": data.get("format", {}).get("duration"),
            "first_pts_seconds": float(first), "last_pts_seconds": float(last),
            "timing": "CFR verificado em todos os PTS; tempos relativos ao primeiro quadro",
            "pts_tolerance_seconds": float(tolerance), "max_pts_error_seconds": float(max_error),
            "full_decode_verified": True}


def frame_seconds(index: int, technical: dict, timestamps: array) -> float:
    """PTS medido; o fim exclusivo usa a exposição CFR do último quadro."""
    tick = Fraction(technical["time_base"])
    if index == len(timestamps):
        return float((timestamps[-1] - timestamps[0]) * tick + 1 / Fraction(technical["frame_rate"]))
    return float((timestamps[index] - timestamps[0]) * tick)


def decoded_frames(path: Path, technical: dict):
    """Leitura sequencial: nenhum seek aproximado nem salto de quadros."""
    import cv2

    capture = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG)
    try:
        if not capture.isOpened():
            raise SceneBankError("OpenCV/FFmpeg não conseguiu abrir o formato deste vídeo.")
        fps = technical["fps"]
        if abs(capture.get(cv2.CAP_PROP_FPS) - fps) > max(1e-3, fps * 1e-4):
            raise SceneBankError("OpenCV e ffprobe discordam sobre a taxa de quadros.")
        count = 0
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            if count >= technical["frame_count"]:
                raise SceneBankError("OpenCV decodificou mais quadros do que a verificação temporal.")
            if frame.shape[:2] != (technical["height"], technical["width"]):
                raise SceneBankError("OpenCV alterou as dimensões/orientação esperadas da origem.")
            position = capture.get(cv2.CAP_PROP_POS_FRAMES)
            if abs(position - (count + 1)) > 0.01:
                raise SceneBankError("O backend não preservou a posição sequencial dos quadros.")
            # POS_MSEC em leitura sequencial foi validado no backend fixado.
            # Desconta o PTS inicial para manter zero relativo ao início do vídeo.
            observed = capture.get(cv2.CAP_PROP_POS_MSEC) / 1000
            expected = count / fps
            if abs(observed - expected) > technical["pts_tolerance_seconds"] + 1e-6:
                raise SceneBankError("Timestamps do OpenCV divergem dos PTS verificados; este formato não pode ser processado sem deslocamento.")
            yield count, frame
            count += 1
        if count != technical["frame_count"]:
            raise SceneBankError(f"Decodificação interrompida: {count}/{technical['frame_count']} quadros.")
    finally:
        capture.release()


def detect_scenes(path: Path, technical: dict, parameters: dict, logger: logging.Logger,
                  timestamps: array) -> list[dict]:
    import cv2
    from scenedetect import AdaptiveDetector, FrameTimecode

    fps = Fraction(technical["frame_rate"])
    minimum = max(1, math.ceil(Fraction(str(parameters["min_scene_len_seconds"])) * fps))
    parameters.update(min_scene_len_frames=minimum, min_scene_len_effective_seconds=float(minimum / fps),
                      detector="PySceneDetect.AdaptiveDetector", window_width=2, min_content_val=15.0,
                      weights={"delta_hue": 1.0, "delta_sat": 1.0, "delta_lum": 1.0, "delta_edges": 0.0},
                      luma_only=False, kernel_size=None, frame_skip=0,
                      detection_width=min(640, technical["width"]), backend="OpenCV/FFmpeg")
    detector = AdaptiveDetector(adaptive_threshold=parameters["threshold"],
                                min_scene_len=minimum, window_width=2, min_content_val=15.0)
    cuts = []
    progress = Progress(logger, "Detecção (quadros)")
    frames = decoded_frames(path, technical)
    try:
        for index, frame in frames:
            if frame.shape[1] > 640:
                frame = cv2.resize(frame, (640, max(1, round(frame.shape[0] * 640 / frame.shape[1]))),
                                   interpolation=cv2.INTER_AREA)
            cuts.extend(cut.frame_num for cut in detector.process_frame(FrameTimecode(index, fps), frame))
            progress.update(index + 1, technical["frame_count"])
        cuts.extend(cut.frame_num for cut in detector.post_process(FrameTimecode(technical["frame_count"] - 1, fps)))
    finally:
        frames.close()
    # Na API 0.7.1, a janela pode antecipar a checagem da duração mínima em
    # dois quadros. Aplicamos o mínimo real aos limites, sem deduplicar imagens.
    boundaries = [0]
    for cut in sorted(set(cuts)):
        if 0 < cut < technical["frame_count"] and cut - boundaries[-1] >= minimum:
            boundaries.append(cut)
    boundaries.append(technical["frame_count"])
    scenes = []
    for position, (start, end) in enumerate(zip(boundaries, boundaries[1:]), 1):
        if not 0 <= start < end <= technical["frame_count"]:
            raise SceneBankError("O detector produziu um intervalo inválido.")
        start_s, end_s = frame_seconds(start, technical, timestamps), frame_seconds(end, technical, timestamps)
        scenes.append({"id": f"cena_{position:05}", "position": position,
                       "start_frame": start, "end_frame_exclusive": end,
                       "start_seconds": start_s, "end_seconds": end_s,
                       "start_timecode": timecode(start_s), "end_timecode": timecode(end_s),
                       "duration_seconds": end_s - start_s,
                       "selected_frame": None, "selected_seconds": None,
                       "selected_timecode": None, "image_path": None,
                       "export_status": "pendente", "quality": None, "error": None})
    progress.update(technical["frame_count"], technical["frame_count"], final=True)
    logger.info("Tomadas detectadas: %s", len(scenes))
    return scenes
