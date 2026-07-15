"""Ponto de entrada da interface desktop do Otimizador de Comprovantes."""

import sys
from pathlib import Path

from PySide6.QtCore import Qt
from PySide6.QtGui import QFont, QFontDatabase
from PySide6.QtWidgets import QApplication

from ui.ui_main import JanelaOtimizador


def configure_application_font(application: QApplication) -> None:
    """Carrega Manrope quando o ativo visual estiver disponível."""
    font_path = Path(__file__).resolve().parents[1] / "public" / "fonts" / "Manrope-Variable.ttf"
    identifier = QFontDatabase.addApplicationFont(str(font_path))
    families = QFontDatabase.applicationFontFamilies(identifier)
    application.setFont(QFont(families[0] if families else "Segoe UI", 10))


def main() -> int:
    """Inicializa a aplicação Qt respeitando o design system local."""
    QApplication.setHighDpiScaleFactorRoundingPolicy(Qt.HighDpiScaleFactorRoundingPolicy.PassThrough)
    application = QApplication(sys.argv)
    application.setStyle("Fusion")
    configure_application_font(application)
    window = JanelaOtimizador()
    window.showMaximized()
    return application.exec()


if __name__ == "__main__":
    raise SystemExit(main())
