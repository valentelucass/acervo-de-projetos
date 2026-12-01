"""Ponto de entrada de linha de comando para o DocVision."""

import logging
import sys

import cv2

try:
    from core.pipeline import DocumentPipeline
    from utils.file_handler import FileHandler
except ModuleNotFoundError:
    from .core.pipeline import DocumentPipeline
    from .utils.file_handler import FileHandler


LOGGER = logging.getLogger(__name__)


def configure_logging() -> None:
    """Configura a saída de logs do aplicativo."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )


def main(arguments: list[str] | None = None) -> int:
    """Processa uma imagem de entrada e grava o comprovante otimizado."""
    configure_logging()
    start_ticks = cv2.getTickCount()
    args = sys.argv[1:] if arguments is None else arguments

    try:
        if len(args) != 2:
            LOGGER.error("Uso: python src/main.py <imagem_entrada> <imagem_saida>")
            return 2

        input_path, output_path = args
        file_handler = FileHandler()

        LOGGER.info("Iniciando processamento: %s", input_path)
        try:
            raw_image = file_handler.load_image(input_path)
            LOGGER.info("Leitura da imagem concluída.")
        except (FileNotFoundError, OSError, ValueError, cv2.error):
            LOGGER.exception("Falha na etapa de leitura da imagem.")
            return 1

        try:
            pipeline = DocumentPipeline()
            processed_image = pipeline.process(raw_image)
            LOGGER.info("Processamento visual concluído.")
        except (FileNotFoundError, RuntimeError, ValueError, cv2.error):
            LOGGER.exception("Falha na etapa de processamento visual.")
            return 1

        try:
            file_handler.save_image(output_path, processed_image)
            LOGGER.info("Imagem otimizada gravada em: %s", output_path)
        except (OSError, ValueError, cv2.error):
            LOGGER.exception("Falha na etapa de gravação da imagem.")
            return 1

        return 0
    finally:
        elapsed_seconds = (cv2.getTickCount() - start_ticks) / cv2.getTickFrequency()
        LOGGER.info("Tempo total de execução: %.3f s", elapsed_seconds)


if __name__ == "__main__":
    sys.exit(main())
