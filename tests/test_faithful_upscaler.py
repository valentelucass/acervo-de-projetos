"""Testes da ampliação que preserva fidelidade documental."""

import unittest

import cv2
import numpy as np

from src.core.faithful_upscaler import FaithfulUpscaler


class FaithfulUpscalerTest(unittest.TestCase):
    def test_uses_deterministic_cubic_interpolation(self) -> None:
        image = np.array([[[0, 0, 0], [255, 255, 255]]], dtype=np.uint8)

        result = FaithfulUpscaler(scale=2).upsample(image)
        expected = cv2.resize(image, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)

        np.testing.assert_array_equal(result, expected)

    def test_scale_one_returns_an_independent_copy(self) -> None:
        image = np.full((4, 4, 3), 120, dtype=np.uint8)

        result = FaithfulUpscaler(scale=1).upsample(image)

        np.testing.assert_array_equal(result, image)
        self.assertIsNot(result, image)


if __name__ == "__main__":
    unittest.main()
