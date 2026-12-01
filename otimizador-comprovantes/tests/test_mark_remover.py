"""Testes de segurança para a remoção autorizada de anotações."""

import unittest

import cv2
import numpy as np

from src.core.mark_remover import AuthorizedMarkRemover


class AuthorizedMarkRemoverTest(unittest.TestCase):
    def setUp(self) -> None:
        self.remover = AuthorizedMarkRemover()
        self.image = np.full((400, 600, 3), 245, dtype=np.uint8)

    def test_preserves_colored_annotation_outside_authorized_region(self) -> None:
        cv2.line(self.image, (30, 30), (150, 30), (255, 0, 0), 8)

        result = self.remover.remove(self.image)

        np.testing.assert_array_equal(result, self.image)

    def test_removes_red_and_blue_marks_inside_authorized_region(self) -> None:
        rows, columns = self.remover.authorized_slices(self.image.shape)
        for index in range(6):
            color = (0, 0, 255) if index % 2 == 0 else (255, 0, 0)
            x = columns.start + 20 + index * 24
            cv2.circle(self.image, (x, rows.start + 32), 7, color, -1)

        result = self.remover.remove(self.image)

        self.assertGreater(float(result.mean()), float(self.image.mean()))
        self.assertTrue(np.array_equal(result[: rows.start], self.image[: rows.start]))

    def test_preserves_isolated_blue_signature_inside_authorized_region(self) -> None:
        rows, columns = self.remover.authorized_slices(self.image.shape)
        cv2.line(
            self.image,
            (columns.start + 10, rows.start + 45),
            (columns.stop - 10, rows.start + 45),
            (255, 0, 0),
            8,
        )

        result = self.remover.remove(self.image)

        np.testing.assert_array_equal(result, self.image)


if __name__ == "__main__":
    unittest.main()
