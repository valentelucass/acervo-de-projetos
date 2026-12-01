"""Testes locais reais; nenhuma dependência de rede ou de vídeos de terceiros."""

from __future__ import annotations

import csv
from array import array
from fractions import Fraction
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "src" / "tools"))
from scene_bank import cli
from scene_bank.common import SceneBankError, executable, subprocess_options
from scene_bank.detection import decoded_frames
from scene_bank.export import contact_sheets
from scene_bank.library import output_folder, prune_libraries, titled_folder
from scene_bank.source import fingerprint, parse_source, slug
from scene_bank.timeline import plan_samples

COLORS = [(20, 20, 235), (20, 220, 20), (235, 20, 20)]


def synthetic(path: Path, sequence: list[tuple[int, int]], fps: float = 24.0,
              moving: bool = False, dark: bool = False) -> Path:
    """sequence contém (número de quadros, cor); AVI/MJPEG local sem áudio."""
    path.parent.mkdir(parents=True, exist_ok=True)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), fps, (320, 180))
    if not writer.isOpened():
        raise RuntimeError("OpenCV não conseguiu gerar o vídeo sintético MJPEG.")
    try:
        index = 0
        for count, color in sequence:
            for _ in range(count):
                frame = np.zeros((180, 320, 3), dtype=np.uint8)
                if not dark:
                    frame[:] = COLORS[color]
                    cv2.rectangle(frame, (18, 18), (100, 120), (245, 245, 245), 3)
                    cv2.putText(frame, chr(65 + color), (130, 100), cv2.FONT_HERSHEY_SIMPLEX,
                                2, (240, 240, 240), 3)
                    if moving:
                        cv2.circle(frame, (30 + index % 250, 148), 9, (210, 210, 210), -1)
                writer.write(frame)
                index += 1
    finally:
        writer.release()
    return path


class SceneBankTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix="scene-bank-tests-")
        cls.directory = Path(cls.temporary.name)
        cls.continuous = synthetic(cls.directory / "vídeos com espaços" / "continuo.avi", [(144, 0)])
        cls.three = synthetic(cls.directory / "tres.avi", [(48, 0), (48, 1), (48, 2)])
        cls.aba = synthetic(cls.directory / "aba.avi", [(48, 0), (48, 1), (48, 0)])
        cls.moving = synthetic(cls.directory / "movimento.avi", [(144, 0)], moving=True)
        cls.ffmpeg = executable("ffmpeg")
        if not cls.ffmpeg or not executable("ffprobe"):
            raise RuntimeError("Instale FFmpeg/ffprobe antes dos testes; não serão simulados.")

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def setUp(self):
        self.output = self.directory / self._testMethodName

    def invoke(self, source=None, *flags, expected=0):
        args = [str(source or self.continuous), "--output", str(self.output), *flags]
        result = subprocess.run([sys.executable, str(ROOT / "src" / "tools" / "extrair_cenas.py"), *args],
                                input="", capture_output=True, text=True, encoding="utf-8",
                                errors="replace", timeout=120, **subprocess_options())
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        manifests = sorted(self.output.glob("*/*/manifest.json"))
        self.assertTrue(manifests, result.stderr)
        path = manifests[-1]
        return path.parent, json.loads(path.read_text(encoding="utf-8")), result

    def assert_bank(self, run_dir, manifest, expected, seconds):
        self.assertEqual(manifest["status"], "completo")
        scenes = manifest["scenes"]
        self.assertEqual(len(scenes), expected)
        self.assertEqual(len(list((run_dir / "frames").glob("*.jpg"))), expected)
        self.assertEqual(manifest["totals"]["images_exported"], expected)
        fps = manifest["technical"]["fps"]
        self.assertAlmostEqual(manifest["technical"]["duration_seconds"], seconds, delta=1 / fps)
        previous = 0
        for position, scene in enumerate(scenes, 1):
            self.assertEqual(scene["position"], position)
            self.assertEqual(scene["start_frame"], previous)
            self.assertLess(scene["start_frame"], scene["end_frame_exclusive"])
            self.assertLessEqual(scene["start_frame"], scene["selected_frame"])
            self.assertLess(scene["selected_frame"], scene["end_frame_exclusive"])
            self.assertLessEqual(scene["start_seconds"], scene["selected_seconds"])
            self.assertLess(scene["selected_seconds"], scene["end_seconds"])
            self.assertEqual(scene["export_status"], "concluido")
            with Image.open(run_dir / scene["image_path"]) as image:
                self.assertEqual(image.size, (320, 180))
            previous = scene["end_frame_exclusive"]
        self.assertEqual(previous, manifest["technical"]["frame_count"])
        self.assertAlmostEqual(sum(scene["duration_seconds"] for scene in scenes), seconds, delta=1 / fps)
        with (run_dir / "cenas.csv").open(encoding="utf-8-sig", newline="") as file:
            rows = list(csv.DictReader(file))
        self.assertEqual(len(rows), expected)
        for row in rows:
            self.assertTrue((run_dir / row["image_path"]).is_file())
        for name in ("catalogo.md", "ANALISAR.md", "processamento.log"):
            self.assertTrue((run_dir / name).is_file())

    def test_continuous_six_seconds_one_jpg(self):
        before = fingerprint(self.continuous)
        run_dir, manifest, _ = self.invoke()
        self.assert_bank(run_dir, manifest, 1, 6)
        self.assertEqual(fingerprint(self.continuous), before)
        self.assertEqual(manifest["scenes"][0]["quality"]["selection"], "central")

    def test_three_shots_two_seconds_each(self):
        run_dir, manifest, _ = self.invoke(self.three)
        self.assert_bank(run_dir, manifest, 3, 6)
        for scene, expected_start in zip(manifest["scenes"], (0, 2, 4)):
            self.assertAlmostEqual(scene["start_seconds"], expected_start, delta=1 / 24)
            self.assertAlmostEqual(scene["duration_seconds"], 2, delta=1 / 24)
            with Image.open(run_dir / scene["image_path"]) as image:
                self.assertEqual(int(np.argmax(image.getpixel((1, 1)))), scene["position"] - 1)
        self.assertEqual(len(manifest["contact_sheets"]), 1)

    def test_a_b_a_keeps_repeated_shot(self):
        run_dir, manifest, _ = self.invoke(self.aba)
        self.assert_bank(run_dir, manifest, 3, 6)
        first = (run_dir / manifest["scenes"][0]["image_path"]).read_bytes()
        third = (run_dir / manifest["scenes"][2]["image_path"]).read_bytes()
        self.assertEqual(first, third)

    def test_continuous_motion_is_not_fragmented(self):
        run_dir, manifest, _ = self.invoke(self.moving)
        self.assert_bank(run_dir, manifest, 1, 6)
        samples = manifest["scenes"][0]["samples"]
        self.assertEqual([s["frame"] for s in samples], [0, 24, 48, 72, 96, 120, 143])
        self.assertEqual(manifest["totals"]["samples_exported"], 7)
        self.assertNotEqual((run_dir / samples[0]["image_path"]).read_bytes(),
                            (run_dir / samples[1]["image_path"]).read_bytes())
        for sample in samples:
            with Image.open(run_dir / sample["image_path"]) as image:
                image.verify()
        self.assertTrue((run_dir / "visualizador.html").is_file())
        self.assertIn('"status": "completo"', (run_dir / "visualizador.html").read_text(encoding="utf-8"))
        with (run_dir / "sequencia.csv").open(encoding="utf-8-sig", newline="") as file:
            self.assertEqual(len(list(csv.DictReader(file))), 7)

    def test_sampling_interval_and_disabled_timeline(self):
        _, manifest, _ = self.invoke(self.three, "--sample-interval", "0.25")
        for scene in manifest["scenes"]:
            start = scene["start_frame"]
            self.assertEqual([s["frame"] for s in scene["samples"]],
                             list(range(start, start + 48, 6)) + [start + 47])
        run_dir, manifest, _ = self.invoke(self.three, "--no-timeline")
        self.assert_bank(run_dir, manifest, 3, 6)
        self.assertFalse((run_dir / "sequencias").exists())
        self.assertFalse((run_dir / "visualizador.html").exists())

    def test_interval_below_frame_period_deduplicates_and_terminates(self):
        scenes = [{"id": "cena_00001", "start_frame": 0, "end_frame_exclusive": 3, "start_seconds": 0}]
        technical = {"time_base": "1/1000", "frame_rate": "2"}
        plan_samples(scenes, technical, array("q", [2000, 2500, 3000]), 1e-12)
        self.assertEqual([s["frame"] for s in scenes[0]["samples"]], [0, 1, 2])
        self.assertEqual([s["seconds"] for s in scenes[0]["samples"]], [0, 0.5, 1])

    def test_sample_write_failure_cannot_report_complete(self):
        from scene_bank.export import save_jpg

        def fail_sample(frame, path, width):
            if path.name == "quadro_00000024.jpg":
                raise PermissionError("falha controlada na sequência")
            return save_jpg(frame, path, width)

        with patch("scene_bank.export.save_jpg", side_effect=fail_sample):
            self.assertEqual(cli.main([str(self.three), "--output", str(self.output)]), 1)
        path = next(self.output.glob("*/*/manifest.json"))
        manifest = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "parcial")
        self.assertEqual(manifest["totals"]["sample_errors"], 1)
        self.assertEqual(manifest["totals"]["images_exported"], 3)
        self.assertIn('"status": "parcial"', (path.parent / "visualizador.html").read_text(encoding="utf-8"))

    def test_twenty_seconds_still_one_shot(self):
        source = synthetic(self.directory / "vinte.avi", [(480, 0)])
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 1, 20)

    def test_short_shots_and_last_edge(self):
        source = synthetic(self.directory / "curto.avi", [(8, 0), (8, 1), (4, 2)], fps=20.0)
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 3, 1)
        self.assertEqual(manifest["scenes"][-1]["end_frame_exclusive"], 20)
        for scene in manifest["scenes"]:
            self.assertEqual([s["frame"] for s in scene["samples"]],
                             [scene["start_frame"], scene["end_frame_exclusive"] - 1])

    def test_one_frame_video(self):
        source = synthetic(self.directory / "um.avi", [(1, 0)])
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 1, 1 / 24)
        self.assertEqual(manifest["scenes"][0]["selected_frame"], 0)
        self.assertEqual(len(manifest["scenes"][0]["samples"]), 1)
        self.assertEqual(set(manifest["scenes"][0]["samples"][0]["roles"]), {"inicio", "fim", "intervalo"})

    def test_rerun_isolated_max_width_and_no_sheets(self):
        first, manifest, _ = self.invoke(self.three)
        digest = hashlib.sha256((first / "frames/cena_00001.jpg").read_bytes()).hexdigest()
        second, revised, _ = self.invoke(self.three, "--threshold", "4", "--max-width", "160", "--no-contact-sheets")
        self.assertNotEqual(first, second)
        self.assertEqual(revised["parameters"]["threshold"], 4)
        self.assertFalse((second / "contatos").exists())
        with Image.open(second / "frames/cena_00001.jpg") as image:
            self.assertEqual(image.size, (160, 90))
        self.assertEqual(hashlib.sha256((first / "frames/cena_00001.jpg").read_bytes()).hexdigest(), digest)
        self.assertEqual(len(list((second / "frames").glob("*.jpg"))), len(revised["scenes"]))

    def test_dark_shot_is_exported_and_flagged(self):
        source = synthetic(self.directory / "escuro.avi", [(24, 0)], dark=True)
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 1, 1)
        self.assertIn("quase_preto", manifest["scenes"][0]["quality"]["flags"])
        self.assertTrue(manifest["warnings"])

    def test_dark_center_uses_only_internal_candidate(self):
        source = self.directory / "centro-escuro.avi"
        writer = cv2.VideoWriter(str(source), cv2.VideoWriter_fourcc(*"MJPG"), 24.0, (320, 180))
        try:
            for index in range(24):
                frame = np.zeros((180, 320, 3), dtype=np.uint8)
                if index != 11:
                    frame[:] = COLORS[0]
                    cv2.putText(frame, "A", (80, 120), cv2.FONT_HERSHEY_SIMPLEX, 3, (240, 240, 240), 4)
                writer.write(frame)
        finally:
            writer.release()
        run_dir, manifest, _ = self.invoke(source, "--threshold", "300")
        self.assert_bank(run_dir, manifest, 1, 1)
        scene = manifest["scenes"][0]
        self.assertNotEqual(scene["selected_frame"], 11)
        self.assertNotIn("quase_preto", scene["quality"]["flags"])
        self.assertEqual(scene["quality"]["selection"], "alternativa_interna")

    def test_noninteractive_no_input_and_invalid_arguments(self):
        for args in ([], ["--threshold", "nan"], ["--min-scene-len", "-1"],
                     ["--sample-interval", "0"], ["--sample-interval", "inf"],
                     ["--sample-interval", "0.25", "--no-timeline"],
                     ["--max-width", "0"], ["arquivo-inexistente.mp4"],
                     ["https://youtube.com/playlist?list=abc"], ["https://example.com/a.mp4"]):
            with self.subTest(args=args):
                result = subprocess.run([sys.executable, str(ROOT / "src" / "tools" / "extrair_cenas.py"), *args],
                                        input="", capture_output=True, timeout=15, **subprocess_options())
                self.assertEqual(result.returncode, 2)
                self.assertNotIn(b"Traceback", result.stderr)

    def test_url_normalization_and_safe_names(self):
        for url in ("https://youtu.be/BaW_jenozKc?si=abc", "https://m.youtube.com/watch?v=BaW_jenozKc&list=x&t=5",
                    "https://youtube.com/shorts/BaW_jenozKc", "youtube.com/live/BaW_jenozKc"):
            self.assertEqual(parse_source(url)["url"], "https://www.youtube.com/watch?v=BaW_jenozKc")
        for url in ("https://youtube.com.evil.example/watch?v=BaW_jenozKc", "https://secret:token@youtube.com/watch?v=BaW_jenozKc"):
            with self.assertRaises(SceneBankError):
                parse_source(url)
        for name in ("CON", "../../A:B|C", "", "LPT1", "um título\n"):
            result = slug(name)
            self.assertNotIn("/", result)
            self.assertNotIn("..", result)
            self.assertNotEqual(result, "CON")
        other = synthetic(self.directory / "outra-pasta" / self.continuous.name, [(24, 1)])
        self.assertNotEqual(parse_source(str(self.continuous))["id"], parse_source(str(other))["id"])

    def test_named_libraries_and_limit_of_five(self):
        base = self.directory / "banco"
        source = parse_source("https://youtu.be/BaW_jenozKc")
        cache = base / "_cache" / source["cache_folder"]
        cache.mkdir(parents=True)
        (cache / "source.json").write_text(json.dumps({"id": source["id"], "title": "Título / de teste"}), encoding="utf-8")
        old = base / source["folder"]
        old.mkdir()
        self.assertEqual(output_folder(base, source), old.name)
        source["folder"] = output_folder(base, source)
        self.assertEqual(titled_folder(source), "Titulo-de-teste-BaW_jenozKc")

        for position in range(6):
            identifier = f"id-{position}"
            library = base / f"video-{position}"
            run = library / "execucao"
            run.mkdir(parents=True)
            (run / "manifest.json").write_text(json.dumps({"source": {"type": "youtube", "id": identifier,
                                                                          "cache_folder": f"youtube-{identifier}"}}), encoding="utf-8")
            cache = base / "_cache" / f"youtube-{identifier}"
            cache.mkdir()
            timestamp = 1_700_000_000_000_000_000 + position * 1_000_000_000
            os.utime(run / "manifest.json", ns=(timestamp, timestamp))
        self.assertEqual(prune_libraries(base, limit=5), ["video-0"])
        self.assertFalse((base / "video-0").exists())
        self.assertFalse((base / "_cache" / "youtube-id-0").exists())
        self.assertTrue((base / "video-5").exists())

    def test_export_failure_partial_status(self):
        from scene_bank.export import save_jpg

        def fail_second(frame, path, width):
            if path.name == "cena_00002.jpg":
                raise PermissionError("falha controlada de escrita")
            return save_jpg(frame, path, width)

        with patch("scene_bank.export.save_jpg", side_effect=fail_second):
            code = cli.main([str(self.three), "--output", str(self.output)])
        self.assertEqual(code, 1)
        manifest = json.loads(next(self.output.glob("*/*/manifest.json")).read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "parcial")
        self.assertEqual(manifest["totals"]["images_exported"], 2)
        self.assertEqual(manifest["scenes"][1]["export_status"], "erro")

    def test_interrupted_export_decode_is_partial(self):
        def interrupted(path, technical):
            frames = decoded_frames(path, technical)
            try:
                for index, frame in frames:
                    if index == 48:
                        raise SceneBankError("falha controlada de decodificação")
                    yield index, frame
            finally:
                frames.close()

        with patch("scene_bank.export.decoded_frames", side_effect=interrupted):
            self.assertEqual(cli.main([str(self.three), "--output", str(self.output)]), 1)
        path = next(self.output.glob("*/*/manifest.json"))
        manifest = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "parcial")
        self.assertEqual(manifest["totals"]["images_exported"], 1)
        self.assertEqual(manifest["scenes"][1]["export_status"], "erro")
        self.assertIn("decodificação", manifest["scenes"][1]["error"])
        self.assertEqual(len(list((path.parent / "frames").glob("*.jpg"))), 1)

    def test_missing_ffprobe_records_failed_status(self):
        original = executable
        with patch("scene_bank.common.executable", side_effect=lambda name: None if name == "ffprobe" else original(name)):
            self.assertEqual(cli.main([str(self.continuous), "--output", str(self.output)]), 1)
        manifest = json.loads(next(self.output.glob("*/*/manifest.json")).read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "falhou")
        self.assertIn("ffprobe", manifest["errors"][0])

    def test_output_directory_is_a_file(self):
        self.output.write_text("não modificar este arquivo", encoding="utf-8")
        with patch("sys.stderr", new_callable=io.StringIO) as terminal:
            self.assertEqual(cli.main([str(self.continuous), "--output", str(self.output)]), 1)
        self.assertIn("permissão de escrita", terminal.getvalue())
        self.assertNotIn("Traceback", terminal.getvalue())
        self.assertEqual(self.output.read_text(encoding="utf-8"), "não modificar este arquivo")

    def test_download_failure_records_reason_without_secret(self):
        import yt_dlp
        from yt_dlp.utils import DownloadError
        with patch.object(yt_dlp.YoutubeDL, "extract_info", side_effect=DownloadError("rede indisponível https://host/video?token=SEGREDO")):
            code = cli.main(["https://youtu.be/BaW_jenozKc", "--output", str(self.output)])
        self.assertEqual(code, 1)
        path = next(self.output.glob("*/*/manifest.json"))
        manifest = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "falhou")
        self.assertIn("rede indisponível", manifest["errors"][0])
        self.assertNotIn("SEGREDO", (path.parent / "processamento.log").read_text(encoding="utf-8"))

    def test_live_video_is_rejected_before_download(self):
        import yt_dlp
        info = {"id": "BaW_jenozKc", "is_live": True, "duration": 12}
        with patch.object(yt_dlp.YoutubeDL, "extract_info", return_value=info), patch.object(yt_dlp.YoutubeDL, "process_ie_result") as download:
            self.assertEqual(cli.main(["https://youtu.be/BaW_jenozKc", "--output", str(self.output)]), 1)
            download.assert_not_called()
        manifest = json.loads(next(self.output.glob("*/*/manifest.json")).read_text(encoding="utf-8"))
        self.assertIn("ao vivo", manifest["errors"][0])

    def test_cache_reused_without_network_and_no_playlist(self):
        seen = {}
        source_video = self.three

        class FakeDownloader:
            def __init__(self, options):
                seen.update(options)
            def __enter__(self):
                return self
            def __exit__(self, *_):
                pass
            def extract_info(self, url, download):
                return {"id": "BaW_jenozKc", "duration": 6, "title": "Título / de teste", "channel": "Teste"}
            def process_ie_result(self, info, download):
                shutil.copyfile(source_video, seen["outtmpl"].replace("%(ext)s", "mp4"))
                return info

        with patch("yt_dlp.YoutubeDL", FakeDownloader):
            self.assertEqual(cli.main(["https://youtu.be/BaW_jenozKc?list=abc", "--output", str(self.output)]), 0)
        with patch("yt_dlp.YoutubeDL", side_effect=AssertionError("cache não deve acessar rede")):
            self.assertEqual(cli.main(["https://youtu.be/BaW_jenozKc", "--output", str(self.output), "--threshold", "4"]), 0)
        manifests = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(self.output.glob("*/*/manifest.json"))]
        self.assertTrue(manifests[-1]["source"]["cache_reused"])
        self.assertTrue(seen["noplaylist"])
        self.assertFalse(seen["skip_unavailable_fragments"])
        self.assertNotIn("cookiefile", seen)
        self.assertEqual(seen["remote_components"], set())

    def ffmpeg_video(self, name, filters, *more):
        path = self.directory / name
        result = subprocess.run([self.ffmpeg, "-v", "error", "-y", "-i", str(self.three),
                                 "-vf", filters, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                                 *more, str(path)], capture_output=True, timeout=60, **subprocess_options())
        self.assertEqual(result.returncode, 0, result.stderr)
        return path

    def test_fractional_fps_mp4_real_decoding(self):
        source = self.ffmpeg_video("fracionario.mp4", "fps=30000/1001")
        run_dir, manifest, _ = self.invoke(source)
        seconds = manifest["technical"]["frame_count"] * 1001 / 30000
        self.assert_bank(run_dir, manifest, 3, seconds)
        self.assertEqual(Fraction(manifest["technical"]["frame_rate"]), Fraction(30000, 1001))
        samples = [sample for scene in manifest["scenes"] for sample in scene["samples"]]
        for second in range(6):
            expected_frame = int(Fraction(second * 30000, 1001))
            self.assertIn(expected_frame, [s["frame"] for s in samples])
        for scene in manifest["scenes"]:
            for sample in scene["samples"]:
                self.assertLessEqual(scene["start_frame"], sample["frame"])
                self.assertLess(sample["frame"], scene["end_frame_exclusive"])

    def test_fractional_fps_mkv_quantized_pts(self):
        source = self.ffmpeg_video("fracionario.mkv", "fps=30000/1001")
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 3, manifest["technical"]["duration_seconds"])
        # Matroska usa ticks inteiros de milissegundo: registrar PTS medido,
        # não o tempo idealizado frame/fps.
        for scene in manifest["scenes"]:
            self.assertAlmostEqual(scene["selected_seconds"] * 1000, round(scene["selected_seconds"] * 1000), places=6)
            for sample in scene["samples"]:
                self.assertAlmostEqual(sample["seconds"] * 1000, round(sample["seconds"] * 1000), places=6)

    def test_nonzero_source_pts_are_recorded(self):
        source = self.ffmpeg_video("deslocado.mp4", "null", "-output_ts_offset", "2")
        run_dir, manifest, _ = self.invoke(source)
        self.assert_bank(run_dir, manifest, 3, 6)
        self.assertAlmostEqual(manifest["technical"]["first_pts_seconds"], 2, delta=1 / 24)
        self.assertEqual(manifest["scenes"][0]["start_seconds"], 0)

    def test_vfr_rejected_without_false_success(self):
        source = self.ffmpeg_video("variavel.mkv", r"setpts=if(lt(N\,48)\,N/(24*TB)\,(2+(N-48)/12)/TB)", "-fps_mode", "vfr")
        run_dir, manifest, _ = self.invoke(source, expected=1)
        self.assertEqual(manifest["status"], "falhou")
        self.assertIn("VFR", manifest["errors"][0])
        self.assertFalse((run_dir / "frames").exists())

    def test_corrupt_file_and_truncated_source(self):
        invalid = self.directory / "invalido.mp4"
        invalid.write_bytes(b"isto nao e video")
        _, manifest, _ = self.invoke(invalid, expected=1)
        self.assertEqual(manifest["status"], "falhou")
        truncated = self.directory / "truncado.avi"
        content = self.three.read_bytes()
        truncated.write_bytes(content[:len(content) // 2])
        _, manifest, _ = self.invoke(truncated, expected=1)
        self.assertEqual(manifest["status"], "falhou")

    def test_interruption_preserves_manifest_and_releases_decoder(self):
        with patch("scene_bank.export.save_jpg", side_effect=KeyboardInterrupt):
            code = cli.main([str(self.three), "--output", str(self.output)])
        self.assertEqual(code, 130)
        path = next(self.output.glob("*/*/manifest.json"))
        manifest = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["status"], "cancelado")
        self.assertEqual(len(manifest["scenes"]), 3)
        renamed = self.three.with_name("liberado.avi")
        self.three.rename(renamed)
        renamed.rename(self.three)

    def test_contact_sheet_pagination_and_relative_paths(self):
        import logging
        run_dir, manifest, _ = self.invoke()
        scenes = [dict(manifest["scenes"][0], id=f"cena_{i:05}") for i in range(1, 18)]
        pages = contact_sheets(run_dir, scenes, logging.getLogger("test"))
        self.assertEqual(len(pages), 2)
        for page in pages:
            self.assertFalse(Path(page).is_absolute())
            with Image.open(run_dir / page) as image:
                self.assertEqual(image.width, 1280)
        moved = self.directory / "banco-movido"
        shutil.copytree(run_dir, moved)
        for scene in manifest["scenes"]:
            self.assertTrue((moved / scene["image_path"]).is_file())

    def test_doctor_never_downloads(self):
        with patch("yt_dlp.YoutubeDL", side_effect=AssertionError("doctor acessou a rede")), patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(cli.main(["--doctor"]), 0)


if __name__ == "__main__":
    unittest.main()
