"""Orquestra o processamento de documentos sem realizar operações de disco."""

import logging

import numpy as np

from .enhancer import ImageEnhancer
from .faithful_upscaler import FaithfulUpscaler
from .mark_remover import AuthorizedMarkRemover
from .transformer import PerspectiveTransformer


LOGGER = logging.getLogger(__name__)


class DocumentPipeline:
    """Retifica e amplia documentos sem alterar seus traços impressos."""

    def __init__(self) -> None:
        """Inicializa os componentes de transformação e limpeza localizada."""
        self._transformer = PerspectiveTransformer()
        self._mark_remover = AuthorizedMarkRemover()
        self._upscaler = FaithfulUpscaler()
        self._illumination_corrector = ImageEnhancer(
            clahe_clip_limit=1.0,
            gamma=1.0,
            sharpen_amount=0.0,
        )

    def process(self, raw_image: np.ndarray) -> np.ndarray:
        """Retifica, amplia e limpa apenas a anotação autorizada."""
        contour = self._transformer.extract_contour(raw_image)
        transformed_image = self._transformer.warp_perspective(raw_image, contour)
        cropped_image = (
            self._transformer.trim_warp_border(transformed_image)
            if contour is not None
            and not self._transformer.contour_touches_image_edge(contour, raw_image.shape)
            else transformed_image
        )
        oriented_image = self._transformer.normalize_orientation(cropped_image)
        upscaled_image = self._upscaler.upsample(oriented_image)
        illuminated_image = self._illumination_corrector.enhance(upscaled_image)
        # A limpeza é a última etapa: filtros posteriores poderiam realçar o
        # halo de uma anotação removida e deformar letras pequenas.
        final_image = self._mark_remover.remove(illuminated_image)
        LOGGER.debug("Pipeline concluído com imagem final de formato %s.", final_image.shape)
        return final_image
