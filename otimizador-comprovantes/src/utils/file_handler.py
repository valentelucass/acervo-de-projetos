"""Operações de entrada e saída de arquivos de imagem."""

import logging
import os

import cv2
import numpy as np


LOGGER = logging.getLogger(__name__)


class FileHandler:
    """Centraliza a leitura, validação e gravação de imagens em disco."""

    def load_image(self, file_path: str) -> np.ndarray:
        """Carrega uma imagem BGR válida a partir de um caminho local."""
        if not isinstance(file_path, str) or not file_path.strip():
            raise ValueError("O caminho da imagem de entrada deve ser uma string não vazia.")

        if not os.path.isfile(file_path):
            raise FileNotFoundError(f"Arquivo de imagem não encontrado: {file_path}")

        if os.path.getsize(file_path) == 0:
            raise ValueError(f"O arquivo de imagem está vazio: {file_path}")

        image = cv2.imread(file_path, cv2.IMREAD_COLOR)
        if image is None or image.size == 0:
            raise ValueError(
                f"Não foi possível decodificar a imagem; o arquivo pode estar corrompido: {file_path}"
            )

        LOGGER.debug("Imagem carregada: %s (%s)", file_path, image.shape)
        return image

    def save_image(self, file_path: str, image_array: np.ndarray) -> None:
        """Cria o diretório de destino e grava a imagem no disco."""
        if not isinstance(file_path, str) or not file_path.strip():
            raise ValueError("O caminho da imagem de saída deve ser uma string não vazia.")

        if not isinstance(image_array, np.ndarray) or image_array.size == 0:
            raise ValueError("A imagem de saída deve ser um array NumPy não vazio.")

        destination_directory = os.path.dirname(os.path.abspath(file_path))
        os.makedirs(destination_directory, exist_ok=True)

        if not cv2.imwrite(file_path, image_array):
            raise ValueError(f"Não foi possível gravar a imagem de saída: {file_path}")

        LOGGER.debug("Imagem gravada: %s (%s)", file_path, image_array.shape)
