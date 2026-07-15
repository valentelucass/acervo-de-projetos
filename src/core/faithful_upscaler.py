"""Ampliação determinística que preserva fielmente os pixels do documento."""

import cv2
import numpy as np


class FaithfulUpscaler:
    """Amplia documentos sem inferir ou reconstruir letras por modelo de IA."""

    def __init__(self, scale: float = 2.0) -> None:
        if scale < 1:
            raise ValueError("scale deve ser maior ou igual a um.")
        self._scale = scale

    def upsample(self, image: np.ndarray) -> np.ndarray:
        """Amplia por interpolação cúbica, sem criar detalhes inexistentes."""
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem deve ser um array NumPy não vazio.")
        if image.ndim not in (2, 3):
            raise ValueError("A imagem deve possuir dois ou três eixos.")
        if self._scale == 1:
            return image.copy()
        return cv2.resize(
            image,
            None,
            fx=self._scale,
            fy=self._scale,
            interpolation=cv2.INTER_CUBIC,
        )
