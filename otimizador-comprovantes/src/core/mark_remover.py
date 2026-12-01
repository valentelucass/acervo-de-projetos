"""Remoção restrita de anotações coloridas no campo autorizado da NFA."""

from dataclasses import dataclass

import cv2
import numpy as np


@dataclass(frozen=True)
class NormalizedRegion:
    """Retângulo expresso como fração da largura e da altura do documento."""

    left: float
    top: float
    right: float
    bottom: float

    def __post_init__(self) -> None:
        if not (0 <= self.left < self.right <= 1 and 0 <= self.top < self.bottom <= 1):
            raise ValueError("A região normalizada deve estar contida na imagem.")

    def to_slices(self, image_shape: tuple[int, ...]) -> tuple[slice, slice]:
        """Converte a região normalizada em fatias seguras para a imagem."""
        height, width = image_shape[:2]
        return (
            slice(int(round(self.top * height)), int(round(self.bottom * height))),
            slice(int(round(self.left * width)), int(round(self.right * width))),
        )


class AuthorizedMarkRemover:
    """Remove tinta colorida somente do espaço em branco de DOCUMENTOS ORIGINÁRIOS."""

    # Campo em branco sob "DOCUMENTOS ORIGINÁRIOS" em uma NFA já retificada.
    DOCUMENTOS_ORIGINARIOS = NormalizedRegion(0.50, 0.750, 0.995, 0.940)
    _MINIMUM_COMPONENTS_FOR_MARK = 5
    _MAXIMUM_SINGLE_COMPONENT_RATIO = 0.60

    def __init__(
        self,
        region: NormalizedRegion = DOCUMENTOS_ORIGINARIOS,
        minimum_saturation: int = 25,
        minimum_value: int = 60,
        inpaint_radius: int = 5,
    ) -> None:
        if not 0 <= minimum_saturation <= 255:
            raise ValueError("minimum_saturation deve estar entre 0 e 255.")
        if not 0 <= minimum_value <= 255:
            raise ValueError("minimum_value deve estar entre 0 e 255.")
        if inpaint_radius <= 0:
            raise ValueError("inpaint_radius deve ser positivo.")
        self._region = region
        self._minimum_saturation = minimum_saturation
        self._minimum_value = minimum_value
        self._inpaint_radius = inpaint_radius

    def remove(self, image: np.ndarray) -> np.ndarray:
        """Reconstrói a tinta colorida da região permitida, sem tocar no restante."""
        color_image = self._to_bgr(image)
        result = color_image.copy()
        rows, columns = self.authorized_slices(color_image.shape)
        roi = color_image[rows, columns]
        if roi.size == 0:
            return result

        mask = self.create_mask(roi)
        if not self.has_confident_mark(mask):
            return result
        # O processamento usa a imagem completa como fonte de vizinhos, porém a
        # máscara continua totalmente contida na região autorizada. Isso evita
        # artefatos na borda da tabela quando a anotação encosta nela.
        full_mask = np.zeros(color_image.shape[:2], dtype=np.uint8)
        full_mask[rows, columns] = mask
        return cv2.inpaint(
            color_image, full_mask, self._inpaint_radius, cv2.INPAINT_TELEA
        )

    def has_confident_mark(self, mask: np.ndarray) -> bool:
        """Valida se a máscara parece uma anotação, e não uma assinatura isolada.

        A posição nunca é uma autorização suficiente para apagar. A anotação de
        referência contém vários componentes coloridos; uma assinatura ou linha
        longa costuma formar um único componente dominante. Em caso de dúvida,
        a remoção é recusada para preservar o documento.
        """
        if not isinstance(mask, np.ndarray) or mask.ndim != 2 or mask.size == 0:
            raise ValueError("A máscara deve ser uma imagem bidimensional não vazia.")
        component_count, _, statistics, _ = cv2.connectedComponentsWithStats(mask)
        areas = statistics[1:, cv2.CC_STAT_AREA]
        if len(areas) < self._MINIMUM_COMPONENTS_FOR_MARK:
            return False
        total_area = int(areas.sum())
        if total_area == 0:
            return False
        largest_component_ratio = int(areas.max()) / total_area
        return largest_component_ratio <= self._MAXIMUM_SINGLE_COMPONENT_RATIO

    def authorized_slices(self, image_shape: tuple[int, ...]) -> tuple[slice, slice]:
        """Retorna a região em que a remoção é explicitamente permitida."""
        return self._region.to_slices(image_shape)

    def create_mask(self, image: np.ndarray) -> np.ndarray:
        """Cria uma máscara de tinta colorida, incluindo bordas antialiasadas."""
        color_image = self._to_bgr(image)
        hsv_image = cv2.cvtColor(color_image, cv2.COLOR_BGR2HSV)
        mask = cv2.inRange(
            hsv_image,
            np.array([0, self._minimum_saturation, self._minimum_value]),
            np.array([180, 255, 255]),
        )
        # A máscara deliberadamente cresce além do núcleo saturado: a escrita
        # fotografada costuma ter halo claro/antialiasado que também precisa ser
        # reconstruído, caso contrário a anotação parece "pintada por cima".
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        connected = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        return cv2.dilate(connected, kernel, iterations=1)

    @staticmethod
    def _to_bgr(image: np.ndarray) -> np.ndarray:
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem deve ser um array NumPy não vazio.")
        if image.ndim == 2:
            return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        if image.ndim == 3 and image.shape[2] == 3:
            return image
        if image.ndim == 3 and image.shape[2] == 4:
            return cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)
        raise ValueError("A imagem deve possuir um, três ou quatro canais.")
