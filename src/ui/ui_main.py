"""Janela principal para processar uma fila local de comprovantes."""

import logging
import traceback
from pathlib import Path

from PySide6.QtCore import QObject, QSize, QThread, QUrl, Signal, Slot, Qt
from PySide6.QtGui import QColor, QDesktopServices, QIcon, QPixmap
from PySide6.QtWidgets import (
    QFileDialog,
    QFrame,
    QGraphicsDropShadowEffect,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QScrollArea,
    QStackedWidget,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

from core.pipeline import DocumentPipeline
from ui.components import CartaoEstatistica, EtiquetaStatus, PALETA_CORES
from utils.file_handler import FileHandler


LOGGER = logging.getLogger(__name__)
PROJECT_DIRECTORY = Path(__file__).resolve().parents[2]
PUBLIC_DIRECTORY = PROJECT_DIRECTORY / "public"
IMAGE_FILTER = "Imagens (*.png *.jpg *.jpeg *.webp *.bmp)"
MAX_VISIBLE_THUMBNAILS = 6


class ProcessingWorker(QObject):
    """Processa uma fila fora da thread da interface."""

    log = Signal(str)
    progress = Signal(int)
    item_started = Signal(int, str)
    item_completed = Signal(int, str)
    item_failed = Signal(int, str)
    finished = Signal()

    def __init__(self, input_paths: list[Path], output_directory: Path) -> None:
        super().__init__()
        self._input_paths = input_paths
        self._output_directory = output_directory

    @Slot()
    def run(self) -> None:
        """Processa todos os arquivos, mantendo a fila ativa após falhas."""
        handler = FileHandler()
        total = len(self._input_paths)
        for index, input_path in enumerate(self._input_paths):
            self.item_started.emit(index, str(input_path))
            self.log.emit(f"[{index + 1}/{total}] Lendo: {input_path.name}")
            try:
                image = handler.load_image(str(input_path))
                self.log.emit("Corrigindo perspectiva, iluminação e enquadramento.")
                self.log.emit("Ampliando sem redesenhar letras ou linhas.")
                result = DocumentPipeline().process(image)
                output_path = self._output_directory / f"{input_path.stem}_otimizado.png"
                handler.save_image(str(output_path), result)
                self.item_completed.emit(index, str(output_path))
                self.log.emit(f"[{index + 1}/{total}] Concluído: {output_path.name}")
            except Exception as error:  # A fila deve continuar no próximo arquivo.
                LOGGER.exception("Falha ao processar %s.", input_path)
                self.item_failed.emit(index, f"{input_path.name}: {error}")
                self.log.emit(f"ERRO em {input_path.name}:\n{traceback.format_exc()}")
            self.progress.emit(int(round((index + 1) * 100 / total)))
        self.finished.emit()


class JanelaOtimizador(QMainWindow):
    """Painel de seleção, fila visual, execução e logs de comprovantes."""

    def __init__(self) -> None:
        super().__init__()
        self._thread: QThread | None = None
        self._worker: ProcessingWorker | None = None
        self._queue: list[Path] = []
        self._processed_count = 0
        self._success_count = 0
        self._failure_count = 0
        self._output_directory = PROJECT_DIRECTORY / "output"
        self._output_folder_opened = False

        self.setWindowTitle("Otimizador de Comprovantes")
        self.setMinimumSize(920, 640)
        self.resize(1120, 720)
        self.setWindowIcon(QIcon(str(PUBLIC_DIRECTORY / "rpa-icons" / "rpa_icon_5.png")))
        self._apply_style()
        self._build_interface()

    def _apply_style(self) -> None:
        self.setStyleSheet(
            """
            QMainWindow, QScrollArea#scrollPrincipal, QScrollArea#scrollPrincipal QWidget#qt_scrollarea_viewport, QWidget#widgetCentral { background: #F3F7FB; }
            QScrollArea#scrollPrincipal { border: none; }
            QFrame#cabecalhoPainel { background: #FFFFFF; border: 1px solid #D9E4F0; border-radius: 24px; }
            QFrame#cartaoPadrao, QFrame#cartaoEstatistica { background: #FFFFFF; border: 1px solid #D9E4F0; border-radius: 20px; }
            QLabel#etiquetaTopo { background: #EAF2FC; color: #21478A; border-radius: 11px; padding: 6px 10px; font-size: 11px; font-weight: 700; }
            QLabel#tituloPrincipal { color: #0F172A; font-size: 28px; font-weight: 800; }
            QLabel#subtitulo, QLabel#detalheCartao, QLabel#textoSecundario { color: #64748B; font-size: 13px; }
            QLabel#rotuloCartao, QLabel#rotuloCampo { color: #64748B; font-size: 12px; font-weight: 700; }
            QLabel#valorCartaoCompacto { color: #0F172A; font-size: 23px; font-weight: 800; }
            QLabel#tituloSecao { color: #0F172A; font-size: 18px; font-weight: 700; }
            QLabel#statusFila { color: #21478A; font-size: 12px; font-weight: 700; }
            QLineEdit { background: #FFFFFF; color: #0F172A; border: 1px solid #C6D6E7; border-radius: 12px; padding: 9px 11px; }
            QPushButton#botaoPrimario { background: #21478A; color: white; border: none; border-radius: 14px; padding: 12px 18px; font-weight: 700; min-width: 150px; }
            QPushButton#botaoPrimario:hover { background: #1A3970; }
            QPushButton#botaoPrimario:pressed { background: #15315E; }
            QPushButton#botaoSecundario { background: #FFFFFF; color: #21478A; border: 1px solid #C6D6E7; border-radius: 12px; padding: 9px 14px; font-weight: 700; }
            QPushButton#botaoSecundario:hover { background: #F8FBFF; }
            QPushButton:disabled { background: #F1F5F9; color: #94A3B8; border-color: #E2E8F0; }
            QListWidget#listaMiniaturas { background: #F7FAFD; border: 1px solid #D9E4F0; border-radius: 12px; padding: 6px; }
            QListWidget#listaMiniaturas::item { color: #334155; border-radius: 8px; padding: 3px; }
            QListWidget#listaMiniaturas::item:selected { background: #EAF2FC; color: #21478A; }
            QProgressBar#barraProgresso { background: #E2E8F0; border: none; border-radius: 7px; height: 14px; text-align: center; color: #21478A; font-weight: 700; }
            QProgressBar#barraProgresso::chunk { background: #21478A; border-radius: 7px; }
            QTextEdit#areaLogs { background: #F7FAFD; color: #334155; border: 1px solid #D9E4F0; border-radius: 12px; padding: 10px; font-family: Consolas; font-size: 11px; }
            """
        )

    def _build_interface(self) -> None:
        scroll = QScrollArea()
        scroll.setObjectName("scrollPrincipal")
        scroll.setWidgetResizable(True)
        central = QWidget()
        central.setObjectName("widgetCentral")
        layout = QVBoxLayout(central)
        layout.setContentsMargins(24, 18, 24, 18)
        layout.setSpacing(12)
        layout.addWidget(self._create_header())
        layout.addWidget(self._create_controls())
        layout.addLayout(self._create_statistics())
        layout.addWidget(self._create_progress())
        layout.addWidget(self._create_logs(), 1)
        scroll.setWidget(central)
        self.setCentralWidget(scroll)

    def _create_header(self) -> QFrame:
        card = self._card("cabecalhoPainel", 34, 10)
        layout = QHBoxLayout(card)
        layout.setContentsMargins(22, 16, 22, 16)
        layout.setSpacing(14)
        logo = QLabel()
        pixmap = QPixmap(str(PUBLIC_DIRECTORY / "logo.png"))
        logo.setPixmap(pixmap.scaledToHeight(48, Qt.SmoothTransformation))
        layout.addWidget(logo, alignment=Qt.AlignVCenter)
        divider = QFrame()
        divider.setFixedWidth(1)
        divider.setStyleSheet("background: #C6D6E7; border: none;")
        layout.addWidget(divider)
        title_box = QVBoxLayout()
        title_box.setSpacing(3)
        tag = QLabel("PROCESSAMENTO LOCAL")
        tag.setObjectName("etiquetaTopo")
        title = QLabel("Otimizador de Comprovantes")
        title.setObjectName("tituloPrincipal")
        subtitle = QLabel("Envie uma ou várias fotos e receba os arquivos em uma pasta local.")
        subtitle.setObjectName("subtitulo")
        title_box.addWidget(tag, alignment=Qt.AlignLeft)
        title_box.addWidget(title)
        title_box.addWidget(subtitle)
        layout.addLayout(title_box, 1)
        status_box = QVBoxLayout()
        status_box.setSpacing(7)
        status_title = QLabel("Status do processo")
        status_title.setObjectName("rotuloCampo")
        self.status = EtiquetaStatus()
        self.status_detail = QLabel("Aguardando comprovantes")
        self.status_detail.setObjectName("textoSecundario")
        status_box.addWidget(status_title)
        status_box.addWidget(self.status, alignment=Qt.AlignLeft)
        status_box.addWidget(self.status_detail)
        layout.addLayout(status_box)
        return card

    def _create_controls(self) -> QFrame:
        card = self._card()
        self.controls_card = card
        card.setFixedHeight(156)
        self.upload_stack = QStackedWidget()
        self.upload_stack.addWidget(self._create_empty_upload_page())
        self.upload_stack.addWidget(self._create_queue_upload_page())
        layout = QVBoxLayout(card)
        layout.setContentsMargins(18, 16, 18, 16)
        layout.addWidget(self.upload_stack)
        return card

    def _create_empty_upload_page(self) -> QWidget:
        page = QWidget()
        layout = QHBoxLayout(page)
        layout.setContentsMargins(2, 0, 2, 0)
        layout.setSpacing(20)
        text_block = QVBoxLayout()
        text_block.setSpacing(5)
        title = QLabel("Enviar comprovantes")
        title.setObjectName("tituloSecao")
        description = QLabel("Selecione uma ou várias fotos para montar a fila de processamento.")
        description.setObjectName("textoSecundario")
        select_button = QPushButton("Selecionar fotos")
        select_button.setObjectName("botaoPrimario")
        select_button.clicked.connect(self._select_images)
        text_block.addWidget(title)
        text_block.addWidget(description)
        layout.addLayout(text_block, 1)
        layout.addWidget(select_button, alignment=Qt.AlignVCenter)
        return page

    def _create_queue_upload_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(8)
        top = QHBoxLayout()
        title = QLabel("Comprovantes na fila")
        title.setObjectName("tituloSecao")
        self.queue_status = QLabel()
        self.queue_status.setObjectName("statusFila")
        self.add_button = QPushButton("Adicionar fotos")
        self.add_button.setObjectName("botaoSecundario")
        self.add_button.clicked.connect(self._select_images)
        self.clear_button = QPushButton("Limpar fila")
        self.clear_button.setObjectName("botaoSecundario")
        self.clear_button.clicked.connect(self._clear_queue)
        top.addWidget(title)
        top.addWidget(self.queue_status)
        top.addStretch()
        top.addWidget(self.add_button)
        top.addWidget(self.clear_button)
        self.thumbnail_list = QListWidget()
        self.thumbnail_list.setObjectName("listaMiniaturas")
        self.thumbnail_list.setViewMode(QListWidget.IconMode)
        self.thumbnail_list.setFlow(QListWidget.LeftToRight)
        self.thumbnail_list.setWrapping(False)
        self.thumbnail_list.setResizeMode(QListWidget.Adjust)
        self.thumbnail_list.setIconSize(QSize(64, 64))
        self.thumbnail_list.setGridSize(QSize(100, 100))
        self.thumbnail_list.setFixedHeight(118)
        self.thumbnail_list.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        self.thumbnail_list.setVerticalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        layout.addLayout(top)
        layout.addWidget(self.thumbnail_list)
        output_row = QHBoxLayout()
        self.output_field = QLineEdit(str(self._output_directory))
        choose_output = QPushButton("Pasta de saída")
        choose_output.setObjectName("botaoSecundario")
        choose_output.clicked.connect(self._select_output_directory)
        self.open_folder_button = QPushButton("Abrir pasta")
        self.open_folder_button.setObjectName("botaoSecundario")
        self.open_folder_button.clicked.connect(self._open_output_folder)
        self.process_button = QPushButton("Processar fila")
        self.process_button.setObjectName("botaoPrimario")
        self.process_button.clicked.connect(self._start_processing)
        output_row.addWidget(self.output_field, 1)
        output_row.addWidget(choose_output)
        output_row.addWidget(self.open_folder_button)
        output_row.addWidget(self.process_button)
        layout.addLayout(output_row)
        return page

    def _create_statistics(self) -> QHBoxLayout:
        layout = QHBoxLayout()
        layout.setSpacing(12)
        self.total_card = CartaoEstatistica("Processados", PALETA_CORES["primaria"], "Arquivos nesta sessão")
        self.success_card = CartaoEstatistica("Concluídos", PALETA_CORES["sucesso"], "Resultados gravados")
        self.failure_card = CartaoEstatistica("Falhas", PALETA_CORES["perigo"], "Erros na fila")
        for card in (self.total_card, self.success_card, self.failure_card):
            layout.addWidget(card)
        return layout

    def _create_progress(self) -> QFrame:
        card = self._card()
        layout = QVBoxLayout(card)
        layout.setContentsMargins(18, 14, 18, 14)
        layout.setSpacing(7)
        top = QHBoxLayout()
        label = QLabel("Progresso da fila")
        label.setObjectName("tituloSecao")
        self.progress_label = QLabel("0%")
        self.progress_label.setStyleSheet("font-size: 20px; font-weight: 800; color: #21478A;")
        top.addWidget(label)
        top.addStretch()
        top.addWidget(self.progress_label)
        self.progress = QProgressBar()
        self.progress.setObjectName("barraProgresso")
        layout.addLayout(top)
        layout.addWidget(self.progress)
        return card

    def _create_logs(self) -> QFrame:
        card = self._card()
        layout = QVBoxLayout(card)
        layout.setContentsMargins(18, 14, 18, 14)
        layout.setSpacing(7)
        title = QLabel("Logs do processo")
        title.setObjectName("tituloSecao")
        description = QLabel("Cada arquivo da fila registra as etapas e eventuais falhas.")
        description.setObjectName("textoSecundario")
        self.logs = QTextEdit()
        self.logs.setObjectName("areaLogs")
        self.logs.setReadOnly(True)
        self.logs.setMinimumHeight(100)
        self._append_log("Aplicação iniciada. Selecione comprovantes para começar.")
        layout.addWidget(title)
        layout.addWidget(description)
        layout.addWidget(self.logs, 1)
        return card

    def _card(self, object_name: str = "cartaoPadrao", blur: int = 24, offset: int = 5) -> QFrame:
        card = QFrame()
        card.setObjectName(object_name)
        shadow = QGraphicsDropShadowEffect(card)
        shadow.setBlurRadius(blur)
        shadow.setOffset(0, offset)
        shadow.setColor(QColor(15, 23, 42, 24))
        card.setGraphicsEffect(shadow)
        return card

    def _select_images(self) -> None:
        paths, _ = QFileDialog.getOpenFileNames(
            self, "Selecionar comprovantes", str(PROJECT_DIRECTORY), IMAGE_FILTER
        )
        if not paths:
            return
        existing = set(self._queue)
        added = [Path(path) for path in paths if Path(path) not in existing]
        self._queue.extend(added)
        self._refresh_queue()
        self._append_log(f"{len(added)} comprovante(s) adicionado(s) à fila.")

    def _refresh_queue(self) -> None:
        self.upload_stack.setCurrentIndex(1 if self._queue else 0)
        if not self._queue:
            self.controls_card.setFixedHeight(156)
            return
        self.controls_card.setFixedHeight(246)
        self.thumbnail_list.clear()
        self._visible_item_count = min(len(self._queue), MAX_VISIBLE_THUMBNAILS)
        for path in self._queue[:MAX_VISIBLE_THUMBNAILS]:
            item = QListWidgetItem(self._thumbnail_icon(path), f"{path.stem[:14]}\nAguardando")
            item.setToolTip(str(path))
            item.setData(Qt.UserRole, str(path))
            item.setTextAlignment(Qt.AlignCenter)
            self.thumbnail_list.addItem(item)
        hidden_count = len(self._queue) - self._visible_item_count
        if hidden_count:
            more_item = QListWidgetItem(f"…\n+{hidden_count} foto(s)")
            more_item.setFlags(Qt.NoItemFlags)
            more_item.setTextAlignment(Qt.AlignCenter)
            more_item.setToolTip(f"Há mais {hidden_count} foto(s) na fila.")
            self.thumbnail_list.addItem(more_item)
            self.queue_status.setText(
                f"{len(self._queue)} selecionado(s) · exibindo {self._visible_item_count}"
            )
        else:
            self.queue_status.setText(f"{len(self._queue)} selecionado(s)")
        self.process_button.setText(f"Processar {len(self._queue)} foto(s)")

    @staticmethod
    def _thumbnail_icon(path: Path) -> QIcon:
        pixmap = QPixmap(str(path))
        if pixmap.isNull():
            return QIcon()
        return QIcon(pixmap.scaled(64, 64, Qt.KeepAspectRatio, Qt.SmoothTransformation))

    def _clear_queue(self) -> None:
        self._queue.clear()
        self._refresh_queue()
        self._append_log("Fila limpa.")

    def _select_output_directory(self) -> None:
        path = QFileDialog.getExistingDirectory(self, "Selecionar pasta de saída", self.output_field.text())
        if path:
            self._output_directory = Path(path)
            self.output_field.setText(path)
            self._output_folder_opened = False
            self._append_log(f"Pasta de saída alterada: {path}")

    def _open_output_folder(self) -> None:
        self._open_output_folder_once()

    def _open_output_folder_once(self) -> None:
        directory = Path(self.output_field.text()).expanduser()
        directory.mkdir(parents=True, exist_ok=True)
        if self._output_folder_opened:
            self._append_log("Pasta de saída já foi aberta nesta sessão.")
            return
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(directory.resolve())))
        self._output_folder_opened = True
        self._append_log("Pasta de saída aberta.")

    def _start_processing(self) -> None:
        if not self._queue:
            QMessageBox.warning(self, "Comprovantes necessários", "Selecione uma ou mais fotos antes de processar.")
            return
        self._output_directory = Path(self.output_field.text()).expanduser()
        invalid_paths = [path.name for path in self._queue if not path.is_file()]
        if invalid_paths:
            QMessageBox.warning(self, "Arquivo indisponível", "Não foi possível encontrar: " + ", ".join(invalid_paths))
            return
        self._set_controls_enabled(False)
        self.progress.setValue(0)
        self.progress_label.setText("0%")
        self.status.atualizar("Processando")
        self.status_detail.setText("Executando fila de comprovantes")
        self._append_log(f"Iniciando fila com {len(self._queue)} comprovante(s).")
        self._thread = QThread(self)
        self._worker = ProcessingWorker(self._queue.copy(), self._output_directory)
        self._worker.moveToThread(self._thread)
        self._thread.started.connect(self._worker.run)
        self._worker.log.connect(self._append_log)
        self._worker.progress.connect(self._update_progress)
        self._worker.item_started.connect(self._on_item_started)
        self._worker.item_completed.connect(self._on_item_completed)
        self._worker.item_failed.connect(self._on_item_failed)
        self._worker.finished.connect(self._on_queue_finished)
        self._worker.finished.connect(self._thread.quit)
        self._thread.finished.connect(self._cleanup_worker)
        self._thread.start()

    @Slot(int, str)
    def _on_item_started(self, index: int, _: str) -> None:
        if index < self._visible_item_count:
            self.thumbnail_list.item(index).setText(f"{self._queue[index].stem[:14]}\nProcessando")

    @Slot(int, str)
    def _on_item_completed(self, index: int, _: str) -> None:
        self._processed_count += 1
        self._success_count += 1
        if index < self._visible_item_count:
            self.thumbnail_list.item(index).setText(f"{self._queue[index].stem[:14]}\nConcluído")
        self._update_statistics()

    @Slot(int, str)
    def _on_item_failed(self, index: int, _: str) -> None:
        self._processed_count += 1
        self._failure_count += 1
        if index < self._visible_item_count:
            self.thumbnail_list.item(index).setText(f"{self._queue[index].stem[:14]}\nFalhou")
        self._update_statistics()

    @Slot(int)
    def _update_progress(self, value: int) -> None:
        self.progress.setValue(value)
        self.progress_label.setText(f"{value}%")

    @Slot()
    def _on_queue_finished(self) -> None:
        if self._failure_count:
            self.status.atualizar("Erro")
            self.status_detail.setText("Fila concluída com falhas; consulte os logs")
        else:
            self.status.atualizar("Sucesso")
            self.status_detail.setText("Todos os comprovantes foram processados")
        self._open_output_folder_once()
        self._append_log("Fila finalizada.")

    def _cleanup_worker(self) -> None:
        if self._worker is not None:
            self._worker.deleteLater()
        if self._thread is not None:
            self._thread.deleteLater()
        self._worker = None
        self._thread = None
        self._set_controls_enabled(True)

    def _set_controls_enabled(self, enabled: bool) -> None:
        for control in (self.add_button, self.clear_button, self.process_button, self.open_folder_button):
            control.setEnabled(enabled)

    def _update_statistics(self) -> None:
        self.total_card.atualizar_valor(self._processed_count)
        self.success_card.atualizar_valor(self._success_count)
        self.failure_card.atualizar_valor(self._failure_count)

    def _append_log(self, message: str) -> None:
        self.logs.append(message)
