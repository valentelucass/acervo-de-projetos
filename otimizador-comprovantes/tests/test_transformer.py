"""Testes para preservar conteúdo que já encosta na borda da fotografia."""

import unittest

import numpy as np

from src.core.transformer import PerspectiveTransformer


class PerspectiveTransformerTest(unittest.TestCase):
    def test_detects_contour_touching_photo_edge(self) -> None:
        contour = np.array([[[10, 0]], [[90, 0]], [[90, 80]], [[10, 80]]])

        self.assertTrue(
            PerspectiveTransformer().contour_touches_image_edge(contour, (81, 100, 3))
        )

    def test_does_not_flag_internal_contour(self) -> None:
        contour = np.array([[[10, 10]], [[90, 10]], [[90, 80]], [[10, 80]]])

        self.assertFalse(
            PerspectiveTransformer().contour_touches_image_edge(contour, (100, 120, 3))
        )


if __name__ == "__main__":
    unittest.main()
