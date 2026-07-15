"""Componentes visuais reutilizáveis do painel desktop."""

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QFrame, QHBoxLayout, QLabel, QVBoxLayout


PALETA_CORES = {
    "primaria": "#21478A",
    "secundaria": "#2B89D9",
    "fundo": "#F3F7FB",
    "sucesso": "#1F7A63",
    "perigo": "#B55045",
    "branco": "#FFFFFF",
    "texto_padrao": "#0F172A",
    "texto_mutado": "#64748B",
    "texto_sutil": "#94A3B8",
    "borda": "#D9E4F0",
    "borda_forte": "#C6D6E7",
}


class EtiquetaStatus(QLabel):
    """Badge de status semântico usado no cabeçalho do painel."""

    _CORES = {
        "Pronto": ("#F8FAFC", "#475569", "#CBD5E1"),
        "Processando": ("#EFF6FF", "#1E40AF", "#BFDBFE"),
        "Sucesso": ("#ECFDF3", "#166534", "#BBF7D0"),
        "Erro": ("#FEF2F2", "#B42318", "#FECACA"),
    }

    def __init__(self, texto: str = "Pronto") -> None:
        super().__init__()
        self.setAlignment(Qt.AlignCenter)
        self.setMinimumWidth(118)
        self.setFixedHeight(34)
        self.atualizar(texto)

    def atualizar(self, texto: str) -> None:
        """Atualiza o texto e as cores semânticas do badge."""
        fundo, cor, borda = self._CORES.get(texto, self._CORES["Pronto"])
        self.setText(texto)
        self.setStyleSheet(
            f"background: {fundo}; color: {cor}; border: 1px solid {borda}; "
            "border-radius: 17px; padding: 6px 14px; font-size: 12px; font-weight: 700;"
        )


class CartaoEstatistica(QFrame):
    """Card compacto para um indicador de processamento."""

    def __init__(self, titulo: str, cor_destaque: str, detalhe: str) -> None:
        super().__init__()
        self.setObjectName("cartaoEstatistica")
        self.setMinimumHeight(82)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(14, 12, 14, 12)
        layout.setSpacing(4)

        topo = QHBoxLayout()
        marcador = QFrame()
        marcador.setFixedSize(10, 10)
        marcador.setStyleSheet(
            f"background: {cor_destaque}; border: none; border-radius: 5px;"
        )
        titulo_rotulo = QLabel(titulo.upper())
        titulo_rotulo.setObjectName("rotuloCartao")
        topo.addWidget(marcador)
        topo.addWidget(titulo_rotulo)
        topo.addStretch()

        self.valor = QLabel("0")
        self.valor.setObjectName("valorCartaoCompacto")
        detalhe_rotulo = QLabel(detalhe)
        detalhe_rotulo.setObjectName("detalheCartao")
        detalhe_rotulo.setWordWrap(True)
        layout.addLayout(topo)
        layout.addWidget(self.valor)
        layout.addWidget(detalhe_rotulo)

    def atualizar_valor(self, valor: int) -> None:
        """Exibe o valor com separador de milhar brasileiro."""
        self.valor.setText(f"{valor:,}".replace(",", "."))
