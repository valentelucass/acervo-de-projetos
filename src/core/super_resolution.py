"""Super-resolução local para documentos de baixa resolução."""

from pathlib import Path

import cv2
import numpy as np


class SuperResolution:
    """Amplia documentos com modelos DNN pré-treinados compatíveis com o OpenCV."""

    _SUPPORTED_ALGORITHMS = {"edsr", "espcn", "fsrcnn", "lapsrn"}

    def __init__(
        self,
        model_path: str | Path | None = None,
        algorithm: str = "fsrcnn",
        scale: int = 2,
    ) -> None:
        """Carrega o modelo local uma única vez por instância do pipeline."""
        normalized_algorithm = algorithm.lower().strip()
        if normalized_algorithm not in self._SUPPORTED_ALGORITHMS:
            raise ValueError(f"Algoritmo de super-resolução inválido: {algorithm}")
        if scale not in (2, 3, 4, 8):
            raise ValueError("A escala de super-resolução deve ser 2, 3, 4 ou 8.")

        default_path = (
            Path(__file__).resolve().parents[2] / "models" / "FSRCNN_x2.pb"
        )
        self._model_path = Path(model_path) if model_path is not None else default_path
        self._algorithm = normalized_algorithm
        self._scale = scale
        self._model = self._load_model()

    def upsample(self, image: np.ndarray) -> np.ndarray:
        """Amplia a imagem em 2x preservando seus canais de cor."""
        if not isinstance(image, np.ndarray) or image.size == 0:
            raise ValueError("A imagem deve ser um array NumPy não vazio.")
        if image.ndim not in (2, 3):
            raise ValueError("A imagem deve possuir dois ou três eixos.")
        if image.ndim == 3 and image.shape[2] not in (3, 4):
            raise ValueError("A imagem colorida deve possuir três ou quatro canais.")

        if image.ndim == 3 and image.shape[2] == 4:
            bgr_image = cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)
            upscaled_image = self._model.upsample(bgr_image)
            alpha_channel = cv2.resize(
                image[:, :, 3],
                (upscaled_image.shape[1], upscaled_image.shape[0]),
                interpolation=cv2.INTER_NEAREST,
            )
            return np.dstack((upscaled_image, alpha_channel))

        return self._model.upsample(image)

    def _load_model(self):
        """Cria e configura a rede DNN a partir do arquivo distribuído com o projeto."""
        if not hasattr(cv2, "dnn_superres"):
            raise RuntimeError(
                "O módulo dnn_superres não está disponível. Instale opencv-contrib-python."
            )
        if not self._model_path.is_file():
            raise FileNotFoundError(
                f"Modelo de super-resolução não encontrado: {self._model_path}"
            )

        model = cv2.dnn_superres.DnnSuperResImpl_create()
        model.readModel(str(self._model_path))
        model.setModel(self._algorithm, self._scale)
        return model
