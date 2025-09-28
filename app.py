from flask import Flask, render_template, request, jsonify, send_file, make_response
import os
import threading
from datetime import datetime, timedelta
import logging
import json
import requests
from bs4 import BeautifulSoup
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException
from webdriver_manager.chrome import ChromeDriverManager
from selenium.webdriver.chrome.service import Service
import time
import re
import tempfile
import io

# Configuração do Flask
app = Flask(__name__)
app.config['SECRET_KEY'] = 'sua-chave-secreta-aqui'

# Configuração de logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Diretório para salvar os resultados (usando temp para Vercel)
RESULTS_DIR = tempfile.mkdtemp() if os.environ.get('VERCEL') else 'resultados'
if not os.path.exists(RESULTS_DIR):
    os.makedirs(RESULTS_DIR)

# Configurações
# Seletores mais abrangentes para diferentes tipos de conteúdo
SELETORES_CONTEUDO_PRINCIPAL = [
    # Seletores semânticos HTML5
    'main', 'article', 'section',
    
    # Seletores de conteúdo comuns
    '.content', '.main-content', '#content', '.container',
    '.post-content', '.entry-content', '.article-content',
    '.page-content', '.single-content', '.blog-content',
    
    # Seletores específicos de CMS populares
    '.post-body', '.entry-body', '.article-body',
    '.content-area', '.primary-content', '.main-area',
    
    # Seletores de texto e parágrafos
    '.text-content', '.body-text', '.article-text',
    '.story-content', '.news-content',
    
    # Seletores de blogs e notícias
    '.post', '.article', '.story', '.news-item',
    '.blog-post', '.news-article',
    
    # Seletores genéricos mais amplos
    '[role="main"]', '[role="article"]',
    '.wrapper', '.inner', '.site-content'
]

# Seletores expandidos para popups e elementos indesejados
SELETORES_COOKIES_POPUP = [
    '.cookie-banner', '.cookie-notice', '.cookie-consent',
    '#cookie-banner', '#cookie-notice', '.gdpr-banner',
    '.privacy-notice', '.consent-banner', '.cookie-bar',
    '.cookie-popup', '.gdpr-popup', '.privacy-popup',
    '.cookie-overlay', '.consent-overlay', '.privacy-overlay',
    '[data-cookie]', '[data-gdpr]', '[data-consent]'
]

# Novos seletores para elementos que devem ser removidos
SELETORES_ELEMENTOS_INDESEJADOS = [
    # Scripts e estilos
    'script', 'style', 'noscript',
    
    # Navegação e estrutura
    'nav', 'header', 'footer', 'aside',
    '.navigation', '.navbar', '.menu', '.sidebar',
    
    # Publicidade e marketing
    '.advertisement', '.ads', '.ad', '.banner-ad',
    '.google-ads', '.adsense', '.sponsored',
    '.promo', '.promotion', '.marketing',
    
    # Popups e overlays
    '.popup', '.modal', '.overlay', '.lightbox',
    '.dialog', '.tooltip', '.dropdown',
    
    # Social e compartilhamento
    '.social-share', '.share-buttons', '.social-media',
    '.follow-us', '.social-icons',
    
    # Comentários e interação
    '.comments', '.comment-section', '.disqus',
    '.facebook-comments', '.livefyre',
    
    # Elementos de interface
    '.breadcrumb', '.pagination', '.tags',
    '.categories', '.metadata', '.byline',
    
    # Widgets e extras
    '.widget', '.related-posts', '.recommended',
    '.newsletter', '.subscription', '.signup',
    
    # Elementos ocultos
    '[style*="display: none"]', '[style*="visibility: hidden"]',
    '.hidden', '.invisible', '.sr-only'
]

def iniciar_driver():
    """Inicializa o driver do Chrome com configurações otimizadas"""
    chrome_options = Options()
    
    # Configurações básicas para melhor performance
    chrome_options.add_argument('--no-sandbox')
    chrome_options.add_argument('--disable-dev-shm-usage')
    chrome_options.add_argument('--disable-gpu')
    chrome_options.add_argument('--disable-extensions')
    chrome_options.add_argument('--disable-plugins')
    chrome_options.add_argument('--disable-images')
    chrome_options.add_argument('--disable-javascript')
    chrome_options.add_argument('--disable-web-security')
    chrome_options.add_argument('--allow-running-insecure-content')
    chrome_options.add_argument('--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')
    
    # Configurações específicas para Vercel (produção)
    if os.environ.get('VERCEL'):
        chrome_options.add_argument('--headless')
        chrome_options.add_argument('--single-process')
        chrome_options.add_argument('--disable-background-timer-throttling')
        chrome_options.add_argument('--disable-renderer-backgrounding')
        chrome_options.add_argument('--disable-backgrounding-occluded-windows')
        chrome_options.binary_location = '/usr/bin/google-chrome'
    else:
        # Configurações para desenvolvimento local (Windows)
        chrome_options.add_argument('--headless')
        chrome_options.add_argument('--disable-logging')
        chrome_options.add_argument('--log-level=3')
        chrome_options.add_argument('--silent')
    
    try:
        # Para ambiente local, usar ChromeDriverManager
        if not os.environ.get('VERCEL'):
            try:
                # Primeira tentativa: usar ChromeDriverManager
                service = Service(ChromeDriverManager().install())
                logger.info("Usando ChromeDriverManager para instalar driver")
            except Exception as e:
                logger.warning(f"ChromeDriverManager falhou: {e}")
                # Segunda tentativa: usar chromedriver do PATH
                service = Service()
                logger.info("Usando chromedriver do PATH do sistema")
        else:
            # Para Vercel, usar chromedriver do sistema
            service = Service('/usr/bin/chromedriver')
        
        # Tentar inicializar o driver
        driver = webdriver.Chrome(service=service, options=chrome_options)
        driver.set_page_load_timeout(30)
        logger.info("Driver Chrome inicializado com sucesso")
        return driver
        
    except Exception as e:
        logger.error(f"Erro ao inicializar driver Chrome: {e}")
        
        # Fallback específico para Windows
        if not os.environ.get('VERCEL'):
            try:
                logger.info("Tentando fallback para Windows...")
                
                # Remover algumas opções que podem causar problemas no Windows
                fallback_options = Options()
                fallback_options.add_argument('--headless')
                fallback_options.add_argument('--no-sandbox')
                fallback_options.add_argument('--disable-dev-shm-usage')
                fallback_options.add_argument('--disable-gpu')
                fallback_options.add_argument('--disable-web-security')
                
                # Tentar sem especificar service (usar Chrome padrão do sistema)
                driver = webdriver.Chrome(options=fallback_options)
                driver.set_page_load_timeout(30)
                logger.info("Driver Chrome inicializado com fallback para Windows")
                return driver
                
            except Exception as e2:
                logger.error(f"Fallback também falhou: {e2}")
                
                # Último recurso: tentar com configuração mínima
                try:
                    logger.info("Tentando configuração mínima...")
                    minimal_options = Options()
                    minimal_options.add_argument('--headless')
                    minimal_options.add_argument('--no-sandbox')
                    
                    driver = webdriver.Chrome(options=minimal_options)
                    driver.set_page_load_timeout(30)
                    logger.info("Driver Chrome inicializado com configuração mínima")
                    return driver
                    
                except Exception as e3:
                    logger.error(f"Configuração mínima falhou: {e3}")
                    raise Exception(f"Não foi possível inicializar o Chrome WebDriver. Verifique se o Google Chrome está instalado. Erros: {e}, {e2}, {e3}")
        
        raise Exception(f"Não foi possível inicializar o Chrome WebDriver: {e}")

def tratar_popups_e_cookies(driver):
    """Remove pop-ups de cookies e consentimento"""
    try:
        wait = WebDriverWait(driver, 3)
        
        # Tenta encontrar e fechar pop-ups de cookies
        for seletor in SELETORES_COOKIES_POPUP:
            try:
                popup = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, seletor)))
                # Procura botão de aceitar/fechar
                botoes = popup.find_elements(By.CSS_SELECTOR, 
                    'button, .accept, .close, [onclick], a')
                for botao in botoes:
                    texto = botao.text.lower()
                    if any(palavra in texto for palavra in ['accept', 'aceitar', 'ok', 'fechar', 'close']):
                        botao.click()
                        time.sleep(1)
                        break
                break
            except:
                continue
    except:
        pass

def rolar_pagina_inteligente(driver):
    """Rola a página para carregar conteúdo dinâmico"""
    try:
        altura_anterior = 0
        tentativas = 0
        max_tentativas = 5
        
        while tentativas < max_tentativas:
            # Rola até o final da página
            driver.execute_script("window.scrollTo(0, document.body.scrollHeight);")
            time.sleep(2)
            
            # Verifica se a altura mudou
            nova_altura = driver.execute_script("return document.body.scrollHeight")
            if nova_altura == altura_anterior:
                break
                
            altura_anterior = nova_altura
            tentativas += 1
            
        # Volta ao topo
        driver.execute_script("window.scrollTo(0, 0);")
        time.sleep(1)
        
    except Exception as e:
        logger.warning(f"Erro no scroll inteligente: {e}")

def processar_url(url, nome_arquivo=None):
    """Processa uma URL e salva o resultado em arquivo .txt"""
    try:
        logger.info(f"Iniciando extração de: {url}")
        
        # Gera nome do arquivo se não fornecido
        if not nome_arquivo:
            # Extrai domínio da URL para criar um nome mais descritivo
            try:
                from urllib.parse import urlparse
                parsed_url = urlparse(url)
                domain = parsed_url.netloc.replace('www.', '').replace('.', '_')
                timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                nome_arquivo = f"{domain}_{timestamp}.txt"
            except:
                timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                nome_arquivo = f"extracao_{timestamp}.txt"
        
        # Garante que o arquivo tenha extensão .txt
        if not nome_arquivo.endswith('.txt'):
            nome_arquivo += '.txt'
        
        caminho_arquivo = os.path.join(RESULTS_DIR, nome_arquivo)
        
        # Inicia o driver e faz a extração
        driver = iniciar_driver()
        
        try:
            driver.get(url)
            logger.info("Página carregada, aguardando...")
            time.sleep(3)
            
            # Trata pop-ups e cookies
            tratar_popups_e_cookies(driver)
            
            # Rola a página inteligentemente
            rolar_pagina_inteligente(driver)
            
            # Extrai o conteúdo usando método avançado
            conteudo = extrair_conteudo_avancado(driver, url)
            
            # Salva no arquivo .txt
            with open(caminho_arquivo, 'w', encoding='utf-8') as f:
                f.write(conteudo)
            
            logger.info(f"Extração concluída: {caminho_arquivo}")
            
            return {
                'sucesso': True,
                'arquivo': nome_arquivo,
                'caminho': caminho_arquivo,
                'tamanho': len(conteudo),
                'mensagem': 'Extração concluída com sucesso!'
            }
            
        finally:
            driver.quit()
            
    except Exception as e:
        logger.error(f"Erro na extração: {e}")
        return {
            'sucesso': False,
            'erro': str(e),
            'mensagem': f'Erro durante a extração: {str(e)}'
        }

def extrair_conteudo_avancado(driver, url):
    """Extrai conteúdo de forma avançada e abrangente"""
    try:
        # Aguardar carregamento completo
        WebDriverWait(driver, 15).until(
            lambda d: d.execute_script("return document.readyState") == "complete"
        )
        
        # Obter título da página
        titulo = driver.title.strip()
        
        # Aguardar elementos dinâmicos carregarem
        time.sleep(3)
        
        # Executar scroll para carregar conteúdo lazy-loaded
        driver.execute_script("""
            let totalHeight = 0;
            let distance = 100;
            let timer = setInterval(() => {
                let scrollHeight = document.body.scrollHeight;
                window.scrollBy(0, distance);
                totalHeight += distance;
                if(totalHeight >= scrollHeight){
                    clearInterval(timer);
                }
            }, 100);
        """)
        time.sleep(5)
        
        # Remover apenas elementos críticos indesejados
        elementos_criticos = ['script', 'style', 'noscript', '.advertisement', '.ads', '.ad']
        for seletor in elementos_criticos:
            try:
                elementos = driver.find_elements(By.CSS_SELECTOR, seletor)
                for elemento in elementos:
                    driver.execute_script("arguments[0].remove();", elemento)
            except:
                continue
        
        # Coletar TODOS os conteúdos possíveis
        conteudos_extraidos = []
        
        # Estratégia 1: Seletores de conteúdo principal (mais flexível)
        for seletor in SELETORES_CONTEUDO_PRINCIPAL:
            try:
                elementos = driver.find_elements(By.CSS_SELECTOR, seletor)
                for elemento in elementos:
                    texto = elemento.text.strip()
                    if len(texto) > 20:  # Reduzido de 100 para 20
                        conteudos_extraidos.append(('seletor_principal', texto))
            except:
                continue
        
        # Estratégia 2: TODOS os parágrafos
        try:
            paragrafos = driver.find_elements(By.TAG_NAME, 'p')
            for p in paragrafos:
                texto_p = p.text.strip()
                if len(texto_p) > 10:  # Reduzido de 50 para 10
                    conteudos_extraidos.append(('paragrafo', texto_p))
        except:
            pass
        
        # Estratégia 3: TODAS as divs com texto
        try:
            divs = driver.find_elements(By.TAG_NAME, 'div')
            for div in divs:
                texto_div = div.text.strip()
                if len(texto_div) > 15 and len(texto_div) < 2000:  # Mais flexível
                    conteudos_extraidos.append(('div_conteudo', texto_div))
        except:
            pass
        
        # Estratégia 4: Spans com texto
        try:
            spans = driver.find_elements(By.TAG_NAME, 'span')
            for span in spans:
                texto_span = span.text.strip()
                if len(texto_span) > 10:
                    conteudos_extraidos.append(('span', texto_span))
        except:
            pass
        
        # Estratégia 5: Headers (h1, h2, h3, etc.)
        try:
            for i in range(1, 7):
                headers = driver.find_elements(By.TAG_NAME, f'h{i}')
                for header in headers:
                    texto_header = header.text.strip()
                    if len(texto_header) > 3:
                        conteudos_extraidos.append(('header', texto_header))
        except:
            pass
        
        # Estratégia 6: Links com texto significativo
        try:
            links = driver.find_elements(By.TAG_NAME, 'a')
            for link in links:
                texto_link = link.text.strip()
                if len(texto_link) > 5:
                    conteudos_extraidos.append(('link', texto_link))
        except:
            pass
        
        # Estratégia 7: Listas (ul, ol)
        try:
            listas = driver.find_elements(By.CSS_SELECTOR, 'ul, ol')
            for lista in listas:
                texto_lista = lista.text.strip()
                if len(texto_lista) > 10:
                    conteudos_extraidos.append(('lista', texto_lista))
        except:
            pass
        
        # Estratégia 8: Fallback para body completo
        if not conteudos_extraidos:
            try:
                body = driver.find_element(By.TAG_NAME, 'body')
                texto_body = body.text.strip()
                conteudos_extraidos.append(('body_completo', texto_body))
            except:
                pass
        
        # Combinar TODOS os conteúdos únicos
        textos_unicos = set()
        conteudo_final_partes = []
        
        # Priorizar por tipo e adicionar conteúdos únicos
        tipos_priorizados = ['header', 'seletor_principal', 'paragrafo', 'div_conteudo', 'lista', 'span', 'link', 'body_completo']
        
        for tipo in tipos_priorizados:
            for tipo_atual, texto in conteudos_extraidos:
                if tipo_atual == tipo and texto not in textos_unicos and len(texto.strip()) > 3:
                    textos_unicos.add(texto)
                    conteudo_final_partes.append(texto)
        
        melhor_conteudo = '\n\n'.join(conteudo_final_partes)
        
        # Limpar e processar o texto
        if melhor_conteudo:
            # Remover linhas vazias excessivas
            linhas = melhor_conteudo.split('\n')
            linhas_limpas = []
            linha_vazia_anterior = False
            
            for linha in linhas:
                linha = linha.strip()
                if linha:
                    # Filtrar linhas muito curtas que podem ser ruído
                    if len(linha) > 3:
                        linhas_limpas.append(linha)
                    linha_vazia_anterior = False
                elif not linha_vazia_anterior and linhas_limpas:
                    linhas_limpas.append('')
                    linha_vazia_anterior = True
            
            # Remover linhas duplicadas consecutivas
            linhas_finais = []
            linha_anterior = ""
            for linha in linhas_limpas:
                if linha != linha_anterior:
                    linhas_finais.append(linha)
                linha_anterior = linha
            
            melhor_conteudo = '\n'.join(linhas_finais)
        
        # Extrair metadados adicionais
        metadados = extrair_metadados(driver)
        
        # Montar conteúdo final
        conteudo_final = f"=== EXTRAÇÃO AVANÇADA DE TEXTO by @valentelucass ===\n"
        conteudo_final += f"TÍTULO: {titulo}\n"
        conteudo_final += f"URL: {url}\n"
        conteudo_final += f"DATA: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}\n"
        
        if metadados:
            conteudo_final += f"DESCRIÇÃO: {metadados.get('description', 'N/A')}\n"
            conteudo_final += f"AUTOR: {metadados.get('author', 'N/A')}\n"
            conteudo_final += f"PALAVRAS-CHAVE: {metadados.get('keywords', 'N/A')}\n"
        
        conteudo_final += "=" * 60 + "\n\n"
        conteudo_final += melhor_conteudo if melhor_conteudo else "Nenhum conteúdo significativo encontrado."
        
        return conteudo_final
        
    except Exception as e:
        logger.error(f"Erro na extração avançada: {e}")
        # Fallback para extração simples
        return extrair_conteudo_simples(driver, url)

def extrair_metadados(driver):
    """Extrai metadados da página"""
    metadados = {}
    
    try:
        # Meta description
        try:
            desc_element = driver.find_element(By.CSS_SELECTOR, 'meta[name="description"]')
            metadados['description'] = desc_element.get_attribute('content')
        except:
            pass
        
        # Meta keywords
        try:
            keywords_element = driver.find_element(By.CSS_SELECTOR, 'meta[name="keywords"]')
            metadados['keywords'] = keywords_element.get_attribute('content')
        except:
            pass
        
        # Author
        try:
            author_element = driver.find_element(By.CSS_SELECTOR, 'meta[name="author"]')
            metadados['author'] = author_element.get_attribute('content')
        except:
            # Tentar outras formas de encontrar autor
            try:
                author_selectors = ['.author', '.by-author', '.post-author', '[rel="author"]']
                for selector in author_selectors:
                    author_elem = driver.find_element(By.CSS_SELECTOR, selector)
                    metadados['author'] = author_elem.text.strip()
                    break
            except:
                pass
    
    except Exception as e:
        logger.error(f"Erro ao extrair metadados: {e}")
    
    return metadados

def extrair_conteudo_simples(driver, url):
    """Extrai conteúdo de forma simples para arquivo .txt"""
    try:
        # Obter título da página
        titulo = driver.title.strip()
        
        # Tentar encontrar o conteúdo principal
        conteudo_principal = None
        for seletor in SELETORES_CONTEUDO_PRINCIPAL:
            try:
                elemento = driver.find_element(By.CSS_SELECTOR, seletor)
                conteudo_principal = elemento
                break
            except:
                continue
        
        # Se não encontrou conteúdo principal, usar body
        if not conteudo_principal:
            conteudo_principal = driver.find_element(By.TAG_NAME, 'body')
        
        # Remover elementos indesejados
        elementos_remover = [
            'script', 'style', 'nav', 'header', 'footer',
            'aside', '.advertisement', '.ads', '.popup',
            '.cookie-banner', '.social-share', '.comments'
        ]
        
        for seletor in elementos_remover:
            try:
                elementos = driver.find_elements(By.CSS_SELECTOR, seletor)
                for elemento in elementos:
                    driver.execute_script("arguments[0].remove();", elemento)
            except:
                continue
        
        # Extrair texto limpo
        texto_limpo = conteudo_principal.text.strip()
        
        # Limpar texto (remover linhas vazias excessivas)
        linhas = texto_limpo.split('\n')
        linhas_limpas = []
        linha_vazia_anterior = False
        
        for linha in linhas:
            linha = linha.strip()
            if linha:
                linhas_limpas.append(linha)
                linha_vazia_anterior = False
            elif not linha_vazia_anterior:
                linhas_limpas.append('')
                linha_vazia_anterior = True
        
        # Montar conteúdo final
        conteudo_final = f"=== EXTRAÇÃO DE TEXTO ===\n"
        conteudo_final += f"TÍTULO: {titulo}\n"
        conteudo_final += f"URL: {url}\n"
        conteudo_final += f"DATA: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}\n"
        conteudo_final += "=" * 50 + "\n\n"
        conteudo_final += '\n'.join(linhas_limpas)
        
        return conteudo_final
        
    except Exception as e:
        return f"Erro ao extrair conteúdo: {str(e)}"

@app.route('/')
def index():
    """Servir a página principal do front-end"""
    return send_file('front-end/index.html')

# Rotas para servir arquivos estáticos do front-end
@app.route('/styles.css')
def serve_css():
    """Servir arquivo CSS"""
    return send_file('front-end/styles.css')

@app.route('/script.js')
def serve_js():
    """Servir arquivo JavaScript"""
    return send_file('front-end/script.js')

@app.route('/favicon.ico')
def serve_favicon():
    """Servir favicon"""
    return send_file('front-end/favicon.ico')

@app.route('/front-end/<path:filename>')
def serve_frontend_static(filename):
    """Servir outros arquivos estáticos do front-end"""
    return send_file(f'front-end/{filename}')

@app.route('/extrair', methods=['POST'])
def extrair():
    """Endpoint para extrair conteúdo de uma URL"""
    try:
        data = request.get_json()
        url = data.get('url')
        filename = data.get('filename')
        
        if not url:
            return jsonify({'sucesso': False, 'mensagem': 'URL é obrigatória'})
        
        # Validar URL
        if not url.startswith(('http://', 'https://')):
            url = 'https://' + url
        
        resultado = processar_url(url, filename)
        return jsonify(resultado)
        
    except Exception as e:
        logger.error(f"Erro no endpoint /extrair: {e}")
        return jsonify({
            'sucesso': False,
            'mensagem': f'Erro interno: {str(e)}'
        })

@app.route('/arquivos')
def listar_arquivos():
    """Lista todos os arquivos extraídos"""
    try:
        arquivos = []
        
        if os.path.exists(RESULTS_DIR):
            for arquivo in os.listdir(RESULTS_DIR):
                if arquivo.endswith('.txt'):
                    caminho = os.path.join(RESULTS_DIR, arquivo)
                    stat = os.stat(caminho)
                    
                    arquivos.append({
                        'nome': arquivo,
                        'tamanho': stat.st_size,
                        'data': datetime.fromtimestamp(stat.st_mtime).isoformat()
                    })
        
        # Ordenar por data de modificação (mais recente primeiro)
        arquivos.sort(key=lambda x: x['data'], reverse=True)
        
        return jsonify({'arquivos': arquivos})
        
    except Exception as e:
        logger.error(f"Erro ao listar arquivos: {e}")
        return jsonify({'arquivos': []})

@app.route('/download/<filename>')
def download_arquivo(filename):
    """Download de um arquivo específico"""
    try:
        caminho_arquivo = os.path.join(RESULTS_DIR, filename)
        
        if not os.path.exists(caminho_arquivo):
            return jsonify({'erro': 'Arquivo não encontrado'}), 404
        
        return send_file(
            caminho_arquivo,
            as_attachment=True,
            download_name=filename,
            mimetype='text/plain'
        )
        
    except Exception as e:
        logger.error(f"Erro ao fazer download: {e}")
        return jsonify({'erro': 'Erro interno'}), 500

@app.route('/download-all')
def download_all():
    """Download de todos os arquivos em um ZIP"""
    try:
        import zipfile
        
        # Criar arquivo ZIP em memória
        zip_buffer = io.BytesIO()
        
        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
            if os.path.exists(RESULTS_DIR):
                for arquivo in os.listdir(RESULTS_DIR):
                    if arquivo.endswith('.txt'):
                        caminho_arquivo = os.path.join(RESULTS_DIR, arquivo)
                        zip_file.write(caminho_arquivo, arquivo)
        
        zip_buffer.seek(0)
        
        response = make_response(zip_buffer.getvalue())
        response.headers['Content-Type'] = 'application/zip'
        response.headers['Content-Disposition'] = 'attachment; filename=arquivos_extraidos.zip'
        
        return response
        
    except Exception as e:
        logger.error(f"Erro ao criar ZIP: {e}")
        return jsonify({'erro': 'Erro interno'}), 500

@app.route('/delete/<filename>', methods=['DELETE'])
def deletar_arquivo(filename):
    """Deletar um arquivo específico"""
    try:
        caminho_arquivo = os.path.join(RESULTS_DIR, filename)
        
        if not os.path.exists(caminho_arquivo):
            return jsonify({'erro': 'Arquivo não encontrado'}), 404
        
        os.remove(caminho_arquivo)
        return jsonify({'sucesso': True, 'mensagem': 'Arquivo deletado com sucesso'})
        
    except Exception as e:
        logger.error(f"Erro ao deletar arquivo: {e}")
        return jsonify({'erro': 'Erro interno'}), 500

@app.route('/excluir_arquivos', methods=['POST'])
def excluir_arquivos():
    """Exclui arquivos extraídos recentes"""
    try:
        data = request.get_json()
        dias = data.get('dias', 1)  # Padrão: excluir arquivos do último dia
        
        # Usar o diretório correto (RESULTS_DIR)
        if not os.path.exists(RESULTS_DIR):
            return jsonify({
                'sucesso': False,
                'erro': 'Diretório de arquivos não encontrado'
            })
        
        # Calcular data limite
        data_limite = datetime.now() - timedelta(days=dias)
        
        arquivos_excluidos = []
        total_arquivos = 0
        
        # Listar todos os arquivos .txt no diretório
        for arquivo in os.listdir(RESULTS_DIR):
            if arquivo.endswith('.txt'):
                caminho_arquivo = os.path.join(RESULTS_DIR, arquivo)
                total_arquivos += 1
                
                # Verificar data de modificação do arquivo
                data_modificacao = datetime.fromtimestamp(os.path.getmtime(caminho_arquivo))
                
                if data_modificacao >= data_limite:
                    try:
                        os.remove(caminho_arquivo)
                        arquivos_excluidos.append({
                            'nome': arquivo,
                            'data_modificacao': data_modificacao.strftime('%d/%m/%Y %H:%M:%S')
                        })
                    except Exception as e:
                        print(f"Erro ao excluir {arquivo}: {e}")
        
        return jsonify({
            'sucesso': True,
            'arquivos_excluidos': len(arquivos_excluidos),
            'total_arquivos': total_arquivos,
            'detalhes': arquivos_excluidos,
            'mensagem': f'{len(arquivos_excluidos)} arquivo(s) excluído(s) dos últimos {dias} dia(s)'
        })
        
    except Exception as e:
        return jsonify({
            'sucesso': False,
            'erro': f'Erro ao excluir arquivos: {str(e)}'
        })

@app.route('/listar_arquivos')
def listar_arquivos_detalhado():
    """Lista todos os arquivos extraídos com informações detalhadas"""
    try:
        arquivos = []
        
        if not os.path.exists(RESULTS_DIR):
            return jsonify({
                'sucesso': False,
                'erro': 'Diretório de arquivos não encontrado'
            })
        
        for arquivo in os.listdir(RESULTS_DIR):
            if arquivo.endswith('.txt'):
                caminho = os.path.join(RESULTS_DIR, arquivo)
                stat = os.stat(caminho)
                
                arquivos.append({
                    'nome': arquivo,
                    'tamanho': stat.st_size,
                    'data_modificacao': datetime.fromtimestamp(stat.st_mtime).isoformat(),
                    'data_criacao': datetime.fromtimestamp(stat.st_ctime).isoformat()
                })
        
        # Ordenar por data de modificação (mais recente primeiro)
        arquivos.sort(key=lambda x: x['data_modificacao'], reverse=True)
        
        return jsonify({
            'sucesso': True,
            'arquivos': arquivos,
            'total': len(arquivos)
        })
        
    except Exception as e:
        return jsonify({
            'sucesso': False,
            'erro': f'Erro ao listar arquivos: {str(e)}'
        })

if __name__ == '__main__':
    print("🚀 Iniciando Extrator de Texto Web...")
    print("📱 Acesse: http://localhost:5000")
    print("📁 Resultados salvos em:", os.path.abspath(RESULTS_DIR))
    app.run(debug=True, host='0.0.0.0', port=5000)