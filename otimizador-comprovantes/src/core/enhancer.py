"""Melhoria visual de documentos com preservação de cor."""

import cv2
import numpy as np


class ImageEnhancer:
    """Limpa documentos mantendo a cor de carimbos, assinaturas e anotações."""

    def __init__(
        self,
        block_size: int = 61,
        constant: int = 11,
        output_scale: float = 1.0,
        clahe_clip_limit: float = 1.4,
        gamma: float = 1.7,
        sharpen_amount: float = 0.65,
        sharpen_sigma: float = 0.8,
    ) -> None:
        """Configura o realce de cor e a opção de binarização legada."""
        if block_size <= 1 or block_size % 2 == 0:
            raise ValueError("block_size deve ser ímpar e maior que um.")
        if output_scale < 1:
            raise ValueError("output_scale deve ser maior ou igual a um.")
        if clahe_clip_limit <= 0:
            raise ValueError("clahe_clip_limit deve ser maior que zero.")
        if gamma <= 0:
            raise ValueError("gamma deve ser maior que zero.")
        if sharpen_amount < 0 or sharpen_sigma <= 0:
            raise ValueError("Os parâmetros de nitidez devem ser positivos.")

        self._block_size = block_size
        self._constant = constant
        self._output_scale = output_scale
        self._clahe_clip_limit = clahe_clip_limit
        self._gamma = gamma
        self._sharpen_amount = sharpen_amount
        self._sharpen_sigma = sharpen_sigma

    def enhance(self, image: np.ndarray) -> np.ndarray:
        """Corrige sombras e realça detalhes sem transformar o documento em P&B.

        A ampliação é deliberadamente aplicada apenas no fim. Assim, os pixels
        intermediários não interferem no contraste das letras nem as tornam
        espessas, problema comum ao ampliar antes da binarização.
        """
        self._validate_image(image)
        color_image = self._to_bgr(image)
        lab_image = cv2.cvtColor(color_image, cv2.COLOR_BGR2LAB)
        lightness = lab_image[:, :, 0]
        normalized_lightness = self._normalize_illumination(lightness)
        enhanced_lightness = cv2.createCLAHE(
            clipLimit=self._clahe_clip_limit, tileGridSize=(8, 8)
        ).apply(normalized_lightness)
        gamma_table = np.array(
            [((value / 255) ** self._gamma) * 255 for value in range(256)],
            dtype=np.uint8,
        )
        enhanced_lightness = cv2.LUT(enhanced_lightness, gamma_table)
        lab_image[:, :, 0] = enhanced_lightness

        enhanced_image = cv2.cvtColor(lab_image, cv2.COLOR_LAB2BGR)
        softened_image = cv2.GaussianBlur(
            enhanced_image, (0, 0), self._sharpen_sigma
        )
        sharpened_image = cv2.addWeighted(
            enhanced_image,
            1 + self._sharpen_amount,
            softened_image,
            -self._sharpen_amount,
            0,
        )

        if self._output_scale == 1:
            return sharpened_image
        return cv2.resize(
            sharpened_image,
            None,
            fx=self._output_scale,
            fy=self._output_scale,
            interpolation=cv2.INTER_LANCZOS4,
        )

    def apply_unsharp_mask(self, image: np.ndarray) -> np.ndarray:
        """Aplica uma convolução de nitidez para destacar as bordas do texto."""
        self._validate_image(image)
        sharpening_kernel = np.array(
            [[0, -1, 0], [-1, 5, -1], [0, -1, 0]], dtype=np.float32
        )
        return cv2.filter2D(image, -1, sharpening_kernel)

    def binarize(self, image: np.ndarray) -> np.ndarray:
        """Produz texto preto e fundo branco sem ampliar ou engrossar as letras."""
        self._validate_image(image)
        gray_image = self._to_grayscale(image)

        if gray_image.dtype != np.uint8:
            gray_image = np.clip(gray_image, 0, 255).astype(np.uint8)

        normalized_image = self._normalize_illumination(gray_image)
        denoised_image = cv2.bilateralFilter(normalized_image, 5, 30, 30)
        sharpened_image = self.apply_unsharp_mask(denoised_image)
        block_size = self._effective_block_size(sharpened_image.shape)
        binary_image = cv2.adaptiveThreshold(
            sharpened_image,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            block_size,
            self._constant,
        )

        if self._output_scale == 1:
            return binary_image
        return cv2.resize(
            binary_image,
            None,
            fx=self._output_scale,
            fy=self._output_scale,
            interpolation=cv2.INTER_NEAREST,
        )

    def _normalize_illumination(self, gray_image: np.ndarray) -> np.ndarray:
        """Clareia sombras amplas sem apagar traços escuros do documento."""
        minimum_side = min(gray_image.shape[:2])
        kernel_size = max(31, (minimum_side // 8) | 1)
        background = cv2.GaussianBlur(gray_image, (kernel_size, kernel_size), 0)
        background = np.maximum(background, 1)
        return cv2.divide(gray_image, background, scale=255)

    def _effective_block_size(self, image_shape: tuple[int, ...]) -> int:
        """Ajusta a janela adaptativa para imagens pequenas sem invalidar o OpenCV."""
        minimum_side = min(image_shape[:2])
        maximum_odd_size = minimum_side if minimum_side % 2 else minimum_side - 1
        block_size = min(self._block_size, maximum_odd_size)
        if block_size <= 1:
            raise ValueError("A imagem é pequena demais para binarização adaptativa.")
        return block_size

    def _to_grayscale(self, image: np.ndarray) -> np.ndarray:
        """Converte imagens de um, três ou quatro canais para escala de cinza."""
        if image.ndim == 2:
            return image
        if image.ndim == 3 and image.shape[2] == 3:
            return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        if image.ndim == 3 and image.shape[2] == 4:
            return cv2.cvtColor(image, cv2.COLOR_BGRA2GRAY)

        raise ValueError("A imagem deve possuir um, três ou quatro canais.")

    def _to_bgr(self, image: np.ndarray) -> np.ndarray:
        """Converte imagens válidas para BGR, preservando a informação de cor."""
        if image.ndim == 2:
            return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        if image.ndim == 3 and image.shape[2] == 3:
            return image
        if image.ndim == 3 and image.shape[2] == 4:
            return cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)

        raise ValueError("A imagem deve possuir um, três ou quatro canais.")

    def _validate_image(self, image: np.ndarray) -> None:
        """Valida a estrutura mínima da imagem recebida pelo processador."""
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem deve ser um array NumPy não vazio.")
