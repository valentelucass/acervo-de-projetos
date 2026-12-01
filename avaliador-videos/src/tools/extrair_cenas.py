"""Entrada pública: python src/tools/extrair_cenas.py URL_OU_ARQUIVO."""

from scene_bank.cli import main

if __name__ == "__main__":
    import sys

    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    raise SystemExit(main())
