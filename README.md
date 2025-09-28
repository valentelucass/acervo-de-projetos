---

# 🤖 Extrator de Texto Web Inteligente

<div align="center">
  <img src="https://img.shields.io/badge/Status-Ativo-brightgreen" alt="Status">
  <img src="https://img.shields.io/badge/Python-3.8+-blue" alt="Python">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="License">
</div>

---

## 🎯 O que é?

Ferramenta para extrair **texto limpo de qualquer site** de forma automática.

✅ Remove anúncios, menus e elementos desnecessários
✅ Interface web simples e bonita
✅ Funciona localmente ou na nuvem (Vercel)
✅ Salva arquivos `.txt` organizados

### 👥 Para quem?

* **Estudantes** 📚 - Salvar artigos para ler offline
* **Pesquisadores** 🔍 - Coletar dados de sites
* **Profissionais** 💼 - Arquivar conteúdo importante

---

## 🛠️ Instalação

### Pré-requisitos

* Python 3.8+
* Google Chrome

### Passo a Passo

```bash
# 1. Clonar o repositório
git clone <seu-repositorio>
cd script-extracao-texto

# 2. Criar ambiente virtual
python -m venv venv
# Windows
venv\Scripts\activate
# Mac/Linux
source venv/bin/activate

# 3. Instalar dependências
pip install -r requirements.txt

# 4. Executar
python app.py
```

Acesse `http://localhost:5000` no navegador.

---

## ⚙️ Configuração Rápida

```bash
# Desenvolvimento
export FLASK_ENV=development
export FLASK_DEBUG=True

# Produção (Vercel)
export VERCEL=true
export FLASK_ENV=production
```

**Observação:** Para Vercel, as opções do Chrome já vêm otimizadas.

---

## 🔗 Endpoints Principais

* **POST** `/extrair` → Extrai texto de uma URL
* **GET** `/arquivos` → Lista arquivos extraídos
* **GET** `/download/<filename>` → Baixa arquivo específico
* **GET** `/download-all` → Baixa todos os arquivos em ZIP

Exemplo de uso:

```python
import requests

url = "https://exemplo.com"
res = requests.post('http://localhost:5000/extrair', json={'url': url, 'filename': 'arquivo'})
print(res.json())
```

---

## 🎨 Interface Web

* **Cores principais:** Roxo, azul e acento ciano
* **Tipografia:** Fonte Inter, hierarquia H1-H3
* **Componentes:** Cards, botões, formulários com validação e feedback visual
* **Responsividade:** Mobile, tablet e desktop

---

## 🔒 Segurança

* Validação de URLs e sanitização de nomes de arquivos
* Timeout de requisições configurável
* Tratamento de erros e logs

---

## 🐛 Troubleshooting

**Problemas comuns:**

1. Chrome não encontrado → Instale o navegador
2. Timeout → Aumente o timeout ou teste URLs menores
3. Arquivos não aparecem → Verifique a pasta `resultados/`

---

## 🤝 Contribuição

1. Fork o projeto
2. Crie uma branch: `git checkout -b feature/nome-da-feature`
3. Faça alterações, adicione testes e rode `pytest`
4. Commit e push
5. Abra um Pull Request

---

## 📜 Licença

MIT License – use livremente, mas cite o autor.

---

<div align="center">
⭐ Feito com ❤️ para facilitar sua vida!  
[🔗 Deploy na Nuvem](https://sua-aplicacao.vercel.app) • [🐛 Reportar Bug](https://github.com/seu-repo/issues)
</div>

---