"""Retificação de perspectiva para documentos em imagens."""

import logging

import cv2
import numpy as np


LOGGER = logging.getLogger(__name__)


class PerspectiveTransformer:
    """Detecta um documento quadrilateral e corrige sua perspectiva."""

    def __init__(
        self,
        min_contour_area_ratio: float = 0.15,
        min_side_length_ratio: float = 0.10,
    ) -> None:
        """Configura os limites geométricos para aceitar um documento."""
        if not 0 < min_contour_area_ratio <= 1:
            raise ValueError("min_contour_area_ratio deve estar entre zero e um.")
        if not 0 < min_side_length_ratio <= 1:
            raise ValueError("min_side_length_ratio deve estar entre zero e um.")

        self._min_contour_area_ratio = min_contour_area_ratio
        self._min_side_length_ratio = min_side_length_ratio

    def _order_points(self, pts: np.ndarray) -> np.ndarray:
        """Ordena quatro pontos em topo-esquerda, topo-direita, base-direita e base-esquerda."""
        if not isinstance(pts, np.ndarray) or pts.size != 8:
            raise ValueError("O contorno deve conter exatamente quatro pontos bidimensionais.")

        points = pts.reshape(4, 2).astype(np.float32)
        ordered = np.zeros((4, 2), dtype=np.float32)

        coordinate_sums = points.sum(axis=1)
        coordinate_differences = np.diff(points, axis=1).reshape(4)

        ordered[0] = points[np.argmin(coordinate_sums)]
        ordered[2] = points[np.argmax(coordinate_sums)]
        ordered[1] = points[np.argmin(coordinate_differences)]
        ordered[3] = points[np.argmax(coordinate_differences)]

        if len(np.unique(ordered, axis=0)) != 4:
            raise ValueError("Não foi possível ordenar quatro vértices distintos.")

        return ordered

    def extract_contour(self, image: np.ndarray) -> np.ndarray | None:
        """Retorna o maior contorno quadrilateral válido encontrado na imagem."""
        gray_image = self._to_grayscale(image)
        blurred_image = cv2.GaussianBlur(gray_image, (5, 5), 0)
        edges = cv2.Canny(blurred_image, 75, 200)

        contours, _ = cv2.findContours(
            edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

        for contour in sorted(contours, key=cv2.contourArea, reverse=True):
            perimeter = cv2.arcLength(contour, True)
            if perimeter <= 0:
                continue

            approximation = cv2.approxPolyDP(contour, 0.02 * perimeter, True)
            if (
                len(approximation) == 4
                and cv2.isContourConvex(approximation)
                and self._is_valid_document_contour(approximation, image.shape)
            ):
                LOGGER.debug(
                    "Contorno externo de documento encontrado com área %.2f.",
                    cv2.contourArea(approximation),
                )
                return approximation

        bright_contour = self._extract_bright_document_contour(
            gray_image, image.shape
        )
        if bright_contour is not None:
            LOGGER.debug("Contorno de documento encontrado por segmentação de luminosidade.")
            return bright_contour

        LOGGER.warning(
            "Nenhum contorno quadrilateral válido foi encontrado; a perspectiva será preservada."
        )
        return None

    def warp_perspective(
        self, image: np.ndarray, contour: np.ndarray | None
    ) -> np.ndarray:
        """Aplica a retificação de perspectiva ou devolve a imagem original em caso de falha."""
        if contour is None:
            LOGGER.info("Etapa de perspectiva ignorada por ausência de contorno válido.")
            return image

        try:
            if not self._is_valid_document_contour(contour, image.shape):
                raise ValueError("O contorno não representa uma região de documento válida.")

            source_points = self._order_points(contour)
            top_left, top_right, bottom_right, bottom_left = source_points

            top_width = np.linalg.norm(top_right - top_left)
            bottom_width = np.linalg.norm(bottom_right - bottom_left)
            right_height = np.linalg.norm(top_right - bottom_right)
            left_height = np.linalg.norm(top_left - bottom_left)

            max_width = int(round(max(top_width, bottom_width)))
            max_height = int(round(max(right_height, left_height)))
            if max_width < 2 or max_height < 2:
                raise ValueError("O contorno encontrado possui dimensões insuficientes.")

            destination_points = np.array(
                [
                    [0, 0],
                    [max_width - 1, 0],
                    [max_width - 1, max_height - 1],
                    [0, max_height - 1],
                ],
                dtype=np.float32,
            )

            transformation_matrix = cv2.getPerspectiveTransform(
                source_points, destination_points
            )
            warped_image = cv2.warpPerspective(
                image, transformation_matrix, (max_width, max_height)
            )
            LOGGER.debug("Perspectiva corrigida para %dx%d pixels.", max_width, max_height)
            return warped_image
        except (cv2.error, TypeError, ValueError) as error:
            LOGGER.warning(
                "Não foi possível corrigir a perspectiva (%s); usando a imagem original.",
                error,
            )
            return image

    def normalize_orientation(self, image: np.ndarray) -> np.ndarray:
        """Gira formulários fotografados de lado para deixar suas linhas na horizontal.

        A orientação é alterada somente quando as linhas longas verticais superam
        com folga as horizontais. Isso evita rotacionar documentos em retrato que
        tenham poucas linhas de formulário.
        """
        gray_image = self._to_grayscale(image)
        minimum_side = min(gray_image.shape[:2])
        if minimum_side < 80:
            return image

        edges = cv2.Canny(cv2.GaussianBlur(gray_image, (3, 3), 0), 50, 150)
        lines = cv2.HoughLinesP(
            edges,
            1,
            np.pi / 180,
            threshold=max(30, minimum_side // 7),
            minLineLength=max(24, minimum_side // 7),
            maxLineGap=max(6, minimum_side // 50),
        )
        if lines is None:
            return image

        horizontal_length = 0.0
        vertical_length = 0.0
        for x1, y1, x2, y2 in lines.reshape(-1, 4):
            angle = abs(np.degrees(np.arctan2(y2 - y1, x2 - x1))) % 180
            length = float(np.hypot(x2 - x1, y2 - y1))
            if angle <= 12 or angle >= 168:
                horizontal_length += length
            elif 78 <= angle <= 102:
                vertical_length += length

        if vertical_length > max(horizontal_length * 2.5, minimum_side * 4):
            LOGGER.info(
                "Documento girado detectado (linhas verticais %.0f, horizontais %.0f).",
                vertical_length,
                horizontal_length,
            )
            return cv2.rotate(image, cv2.ROTATE_90_COUNTERCLOCKWISE)

        return image

    def trim_warp_border(self, image: np.ndarray) -> np.ndarray:
        """Remove a faixa mínima criada nas bordas pela interpolação do warp."""
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem de entrada deve ser um array NumPy não vazio.")

        height, width = image.shape[:2]
        margin = max(1, min(height, width) // 100)
        if height <= margin * 2 or width <= margin * 2:
            return image
        return image[margin:-margin, margin:-margin]

    def contour_touches_image_edge(
        self, contour: np.ndarray, image_shape: tuple[int, ...], tolerance: int = 2
    ) -> bool:
        """Indica se a foto já corta uma borda do documento.

        Nessa situação, remover a faixa técnica do warp apagaria conteúdo real
        junto da borda, como campos preenchidos próximos ao topo da foto.
        """
        if not isinstance(contour, np.ndarray) or len(image_shape) < 2:
            raise ValueError("O contorno e o formato da imagem devem ser válidos.")
        if tolerance < 0:
            raise ValueError("tolerance não pode ser negativo.")
        height, width = image_shape[:2]
        points = contour.reshape(-1, 2)
        return bool(
            np.any(points[:, 0] <= tolerance)
            or np.any(points[:, 1] <= tolerance)
            or np.any(points[:, 0] >= width - 1 - tolerance)
            or np.any(points[:, 1] >= height - 1 - tolerance)
        )

    def _extract_bright_document_contour(
        self, gray_image: np.ndarray, image_shape: tuple[int, ...]
    ) -> np.ndarray | None:
        """Localiza um papel claro sobre um fundo mais escuro quando as bordas falham."""
        _, bright_regions = cv2.threshold(
            gray_image, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
        )
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15))
        connected_regions = cv2.morphologyEx(
            bright_regions, cv2.MORPH_CLOSE, kernel
        )
        contours, _ = cv2.findContours(
            connected_regions, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

        for contour in sorted(contours, key=cv2.contourArea, reverse=True):
            perimeter = cv2.arcLength(contour, True)
            if perimeter <= 0:
                continue

            approximation = cv2.approxPolyDP(contour, 0.02 * perimeter, True)
            if (
                len(approximation) == 4
                and cv2.isContourConvex(approximation)
                and self._is_valid_document_contour(approximation, image_shape)
            ):
                return approximation

        return self._extract_partial_document_contour(bright_regions, image_shape)

    def _extract_partial_document_contour(
        self, bright_regions: np.ndarray, image_shape: tuple[int, ...]
    ) -> np.ndarray | None:
        """Estima a área do papel quando apenas sua borda superior está visível."""
        image_height, image_width = image_shape[:2]
        smoothed_regions = cv2.blur(bright_regions, (15, 15))
        columns: list[int] = []
        first_bright_rows: list[int] = []

        for column in range(image_width):
            bright_rows = np.flatnonzero(smoothed_regions[:, column] >= 180)
            if bright_rows.size > 0:
                columns.append(column)
                first_bright_rows.append(int(bright_rows[0]))

        if len(columns) < image_width * 0.95:
            return None

        try:
            slope, intercept = np.polyfit(columns, first_bright_rows, 1)
        except (np.linalg.LinAlgError, ValueError):
            return None
        predicted_rows = slope * np.asarray(columns) + intercept
        median_error = np.median(
            np.abs(np.asarray(first_bright_rows) - predicted_rows)
        )
        left_top = int(round(intercept))
        right_top = int(round(slope * (image_width - 1) + intercept))

        if (
            median_error > image_height * 0.05
            or left_top < 0
            or right_top < 0
            or left_top > image_height * 0.35
            or right_top > image_height * 0.35
        ):
            return None

        approximation = np.array(
            [
                [[0, left_top]],
                [[image_width - 1, right_top]],
                [[image_width - 1, image_height - 1]],
                [[0, image_height - 1]],
            ],
            dtype=np.float32,
        )
        if self._is_valid_document_contour(approximation, image_shape):
            LOGGER.debug("Contorno parcial de documento estimado pela borda superior.")
            return approximation

        return None

    def _is_valid_document_contour(
        self, contour: np.ndarray, image_shape: tuple[int, ...]
    ) -> bool:
        """Verifica se o quadrilátero possui área e lados compatíveis com um documento."""
        if len(image_shape) < 2 or not isinstance(contour, np.ndarray):
            return False

        image_height, image_width = image_shape[:2]
        image_area = float(image_height * image_width)
        contour_area = abs(cv2.contourArea(contour))
        if contour_area < image_area * self._min_contour_area_ratio:
            return False

        try:
            ordered_points = self._order_points(contour)
        except ValueError:
            return False

        top_left, top_right, bottom_right, bottom_left = ordered_points
        top_width = np.linalg.norm(top_right - top_left)
        bottom_width = np.linalg.norm(bottom_right - bottom_left)
        right_height = np.linalg.norm(top_right - bottom_right)
        left_height = np.linalg.norm(top_left - bottom_left)

        minimum_width = image_width * self._min_side_length_ratio
        minimum_height = image_height * self._min_side_length_ratio
        if (
            min(top_width, bottom_width) < minimum_width
            or min(left_height, right_height) < minimum_height
        ):
            return False

        return True

    def _to_grayscale(self, image: np.ndarray) -> np.ndarray:
        """Converte uma imagem em escala de cinza sem alterar sua origem."""
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem de entrada deve ser um array NumPy não vazio.")

        if image.ndim == 2:
            return image
        if image.ndim == 3 and image.shape[2] == 3:
            return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        if image.ndim == 3 and image.shape[2] == 4:
            return cv2.cvtColor(image, cv2.COLOR_BGRA2GRAY)

        raise ValueError("A imagem deve possuir um, três ou quatro canais.")
