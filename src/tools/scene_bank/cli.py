"""Orquestração pelo terminal, progresso e estados de conclusão."""

from __future__ import annotations

import argparse
from array import array
from datetime import datetime, timezone
import math
import os
from pathlib import Path
import sys
import uuid

from . import __version__
from .common import SceneBankError, atomic_json, clean_message, environment, make_logger
from .source import obtain_source, parse_source


class Parser(argparse.ArgumentParser):
    def format_help(self):
        return super().format_help().replace("usage:", "uso:")

    def error(self, message):
        self.print_usage(sys.stderr)
        self.exit(2, f"Erro de uso: {message}\n")


def positive(value: str) -> float:
    try:
        number = float(value)
        if not math.isfinite(number) or number <= 0:
            raise ValueError()
        return number
    except ValueError as exc:
        raise argparse.ArgumentTypeError("use um número positivo e finito (decimal com ponto)") from exc


def positive_int(value: str) -> int:
    try:
        number = int(value)
        if number <= 0:
            raise ValueError()
        return number
    except ValueError as exc:
        raise argparse.ArgumentTypeError("use um número inteiro positivo") from exc


def parser() -> argparse.ArgumentParser:
    result = Parser(description="Extrai tomadas e sequências de imagens a cada segundo de um vídeo.",
                    add_help=False, formatter_class=argparse.RawDescriptionHelpFormatter,
                    epilog='''Exemplos, a partir da raiz do repositório:
  python src/tools/extrair_cenas.py "https://www.youtube.com/watch?v=BaW_jenozKc"
  python src/tools/extrair_cenas.py "C:/Videos/meu documentário.mp4"
  python src/tools/extrair_cenas.py "video.mp4" --threshold 3.0 --min-scene-len 0.3
  python src/tools/extrair_cenas.py --doctor

"Cena" significa tomada detectada por mudança visual, não análise semântica.
Limiar menor aumenta a sensibilidade. O mínimo pode agrupar tomadas muito curtas.''')
    result._positionals.title = "entrada"
    result._optionals.title = "opções"
    result.add_argument("input", nargs="?", metavar="URL_OU_ARQUIVO", help="link individual do YouTube ou caminho local")
    result.add_argument("-h", "--help", action="help", help="mostrar esta ajuda e sair")
    result.add_argument("--output", default="dist/banco_cenas", metavar="PASTA", help="pasta base de saída (padrão: dist/banco_cenas)")
    result.add_argument("--threshold", type=positive, default=3.0, metavar="VALOR", help="limiar adaptativo (padrão: 3.0)")
    result.add_argument("--min-scene-len", type=positive, default=0.3, metavar="SEGUNDOS", help="mínimo entre cortes (padrão: 0.3 s; pode agrupar tomadas menores)")
    result.add_argument("--max-width", type=positive_int, default=1920, metavar="PIXELS", help="largura máxima dos JPGs, sem ampliar (padrão: 1920)")
    result.add_argument("--no-contact-sheets", action="store_true", help="omitir folhas de contato")
    sampling = result.add_mutually_exclusive_group()
    sampling.add_argument("--sample-interval", type=positive, default=1.0, metavar="SEGUNDOS",
                          help="intervalo das amostras (padrão: 1 s; use 0.25 para quatro por segundo)")
    sampling.add_argument("--no-timeline", action="store_true", help="salvar somente uma imagem representativa por tomada")
    result.add_argument("--doctor", action="store_true", help="verificar ambiente e dependências, sem download")
    return result


def doctor() -> int:
    report = environment()
    print(f"Python {report['python']}: {report['python_path']}")
    print(f"Ambiente virtual: {'sim' if report['virtualenv'] else 'não'}")
    for name, version in report["packages"].items():
        print(f"{name}: {version or 'AUSENTE/INVÁLIDO'}")
    for name, info in report["executables"].items():
        print(f"{name}: {info['version'] or 'não encontrado'} ({info['path'] or '-'})")
    for error in report["errors_local"] + report["errors_youtube"]:
        print(f"PENDÊNCIA: {error}")
    print(f"Processamento local: {'pronto' if not report['errors_local'] else 'pendente'}")
    print(f"YouTube: {'dependências prontas; acesso à rede não testado' if not report['errors_local'] + report['errors_youtube'] else 'pendente'}")
    return int(bool(report["errors_local"] + report["errors_youtube"]))


def run(args, source: dict) -> int:
    from .detection import detect_scenes, probe_video
    from .export import contact_sheets, export_frames, verify_outputs, write_indexes
    from .library import output_folder, prune_libraries, rename_library, titled_folder
    from .timeline import plan_samples

    base = Path(args.output).expanduser().resolve()
    source["folder"] = output_folder(base, source)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ") + "-" + uuid.uuid4().hex[:8]
    run_dir = base / source["folder"] / run_id
    try:
        run_dir.mkdir(parents=True, exist_ok=False)
        logger = make_logger(run_dir)
    except OSError as exc:
        print(f"Erro ao criar a saída; confira o caminho e a permissão de escrita: {clean_message(exc)}", file=sys.stderr)
        return 1
    parameters = {"threshold": args.threshold, "min_scene_len_seconds": args.min_scene_len,
                  "max_width": args.max_width, "contact_sheets": not args.no_contact_sheets,
                  "sample_interval_seconds": None if args.no_timeline else args.sample_interval}
    manifest = {"schema_version": "1.1", "tool_version": __version__, "run_id": run_id,
                "started_at": datetime.now(timezone.utc).isoformat(), "finished_at": None,
                "status": "em_andamento", "source": source, "parameters": parameters,
                "versions": {}, "technical": None, "warnings": [], "errors": [],
                "totals": {}, "scenes": [], "contact_sheets": [], "last_completed_stage": None,
                "interval_convention": "start inclusive, end exclusive; zero-based frame indices"}

    def checkpoint():
        scenes = manifest["scenes"]
        manifest["totals"] = {"scenes_detected": len(scenes),
                              "images_exported": sum(s["export_status"] == "concluido" for s in scenes),
                              "export_errors": sum(s["export_status"] == "erro" for s in scenes),
                              "pending": sum(s["export_status"] == "pendente" for s in scenes),
                              "samples_expected": sum(len(s.get("samples", [])) for s in scenes),
                              "samples_exported": sum(p["export_status"] == "concluido" for s in scenes for p in s.get("samples", [])),
                              "sample_errors": sum(p["export_status"] == "erro" for s in scenes for p in s.get("samples", []))}
        atomic_json(run_dir / "manifest.json", manifest)

    exit_code = 1
    try:
        checkpoint()
        logger.info("Execução: %s", run_dir)
        logger.info("Verificação do ambiente...")
        env = environment()
        manifest["versions"] = env
        if env["errors_local"]:
            raise SceneBankError(" ".join(env["errors_local"]))
        logger.info("Obtenção da origem...")
        path = obtain_source(source, base, env, logger)
        source["folder"] = titled_folder(source)
        try:
            source["relative_path"] = Path(os.path.relpath(path, run_dir)).as_posix()
        except ValueError:
            source["relative_path"] = None  # Unidades Windows diferentes.
        manifest["last_completed_stage"] = "origem"
        checkpoint()
        logger.info("Leitura e verificação integral da base temporal...")
        timestamps = array("q")  # Oito bytes por PTS; nunca armazena o vídeo inteiro em RAM.
        technical = probe_video(path, env["executables"]["ffprobe"]["path"], logger, timestamps)
        manifest["technical"] = technical
        manifest["last_completed_stage"] = "verificacao_temporal"
        checkpoint()
        logger.info("Detecção adaptativa de tomadas...")
        manifest["scenes"] = detect_scenes(path, technical, parameters, logger, timestamps)
        if not args.no_timeline:
            plan_samples(manifest["scenes"], technical, timestamps, args.sample_interval)
        manifest["last_completed_stage"] = "deteccao"
        checkpoint()
        logger.info("Exportação das imagens representativas e sequências temporais...")
        export_frames(path, run_dir, technical, manifest["scenes"], args.max_width, logger, checkpoint, timestamps)
        # A entrada local nunca é modificada. Uma mudança externa invalida a execução.
        current = path.stat()
        original = source["fingerprint"]
        if (current.st_size, current.st_mtime_ns) != (original["size_bytes"], original["mtime_ns"]):
            raise SceneBankError("A origem foi alterada durante o processamento.")
        for scene in manifest["scenes"]:
            if scene["export_status"] == "concluido" and scene["quality"]["flags"]:
                manifest["warnings"].append(f"{scene['id']}: " + ", ".join(scene["quality"]["flags"]))
        failed = [scene for scene in manifest["scenes"] if scene["export_status"] != "concluido"]
        if failed:
            raise SceneBankError(f"{len(failed)} tomada(s) sem JPG concluído; veja os registros de exportação.")
        manifest["last_completed_stage"] = "exportacao"
        if not args.no_contact_sheets:
            manifest["contact_sheets"] = contact_sheets(run_dir, manifest["scenes"], logger)
        write_indexes(run_dir, manifest)
        verify_outputs(run_dir, manifest)
        manifest["status"] = "completo"
        manifest["last_completed_stage"] = "indices_e_conferencia"
        exit_code = 0
    except KeyboardInterrupt:
        manifest["status"] = "cancelado"
        manifest["errors"].append("Interrompido pelo usuário (Ctrl+C).")
        logger.warning("Processamento cancelado; os resultados já concluídos serão preservados.")
        exit_code = 130
    except Exception as exc:
        manifest["status"] = "parcial" if any(s["export_status"] == "concluido" for s in manifest["scenes"]) else "falhou"
        manifest["errors"].append(clean_message(exc))
        logger.error("Erro: %s", clean_message(exc))
        logger.debug("Detalhes da falha", exc_info=True)
    finally:
        manifest["finished_at"] = datetime.now(timezone.utc).isoformat()
        try:
            checkpoint()
            write_indexes(run_dir, manifest)
        except Exception as exc:
            if manifest["status"] == "completo":
                manifest["status"] = "parcial"
                exit_code = 1
            manifest["errors"].append(f"Falha ao finalizar índices: {clean_message(exc)}")
            logger.error("Falha ao finalizar índices: %s", exc)
            try:
                checkpoint()
            except OSError:
                logger.error("Não foi possível atualizar o manifesto; o resultado não está completo.")
        logger.info("Status: %s. JPGs: %s/%s.", manifest["status"],
                    manifest["totals"].get("images_exported", 0), len(manifest["scenes"]))
        if not args.no_timeline:
            logger.info("Amostras temporais: %s/%s. Abra visualizador.html na pasta de saída.",
                        manifest["totals"].get("samples_exported", 0), manifest["totals"].get("samples_expected", 0))
        for handler in logger.handlers[:]:
            handler.close()
            logger.removeHandler(handler)
    final_run_dir = run_dir
    removed = []
    if exit_code == 0 and manifest["status"] == "completo":
        try:
            final_library = rename_library(run_dir.parent, source)
            final_run_dir = final_library / run_id
        except OSError as exc:
            print(f"Aviso: a extração foi concluída, mas não foi possível finalizar a organização do banco: {clean_message(exc)}")
        try:
            removed = prune_libraries(base, protected=final_run_dir.parent)
        except OSError as exc:
            print(f"Aviso: a extração foi concluída, mas não foi possível aplicar o limite do banco: {clean_message(exc)}")
    print(f"Saída: {final_run_dir}")
    if removed:
        print(f"Banco limitado a 5 vídeos: removido(s) o(s) mais antigo(s): {', '.join(removed)}")
    return exit_code


def main(argv: list[str] | None = None) -> int:
    cli = parser()
    args = cli.parse_args(argv)
    try:
        if args.doctor:
            return doctor()
        if not args.input:
            if sys.stdin.isatty():
                args.input = input("Link individual do YouTube ou caminho do vídeo: ").strip()
            else:
                cli.print_help(sys.stderr)
                print("Erro de uso: informe URL_OU_ARQUIVO em execução não interativa.", file=sys.stderr)
                return 2
        try:
            source = parse_source(args.input)
        except (SceneBankError, OSError) as exc:
            print(f"Erro de entrada: {clean_message(exc)}", file=sys.stderr)
            return 2
        return run(args, source)
    except (KeyboardInterrupt, EOFError):
        print("Operação cancelada.", file=sys.stderr)
        return 130
    except Exception as exc:
        print(f"Erro: {clean_message(exc)}", file=sys.stderr)
        return 1
