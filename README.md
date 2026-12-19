# Nocturna Libri

Leitor de livros e documentos PDF **local-first**, privado e offline, projetado para **estudos pessoais** e **colaboração com colegas** — sem build obrigatório e sem enviar seus PDFs para servidores.

## Funcionalidades

### Leitura & Conforto Visual
- Modos **Página Dupla** (com opção **Capa Isolada** para livros vs. slides), **Página Única** e **Rolagem Vertical Contínua**
- Animação 3D de virada de página sincronizada via `animationend` (com suporte a `prefers-reduced-motion`)
- **Zoom nítido HiDPI (50%–300%)** com re-renderização automática, **pan** ao arrastar e **pinch-to-zoom** no toque
- **Camada de texto selecionável (`textLayer`)** com cópia limpa de citações (normalizando hifenização) e **links internos/externos seguros**
- Temas visuais aplicados ao próprio papel do PDF: **Papel Creme**, **Claro Neutro**, **Sépia**, **Noturno** e **Alto Contraste**
- **Rotação de página (+90°)**, **recorte de margens**, **régua de leitura** e ajuste à **largura** ou **página**
- Suporte a **PDFs protegidos por senha** e páginas retrato/paisagem mistas
- Painel lateral unificado com **Miniaturas lazy (`IntersectionObserver`)**, **Sumário (Outline/TOC)**, **Busca full-text (`Ctrl+F`)**, **Marcadores** e **Caderno de Notas**
- **Paleta de Comandos (`Ctrl+K`)**, Modo Foco e Tela Cheia
- **Web Worker real** do PDF.js em `http://`/`https://` (com fallback automático sob demanda em `file://`)

### Estudo Pessoal
- **Biblioteca pessoal (IndexedDB)** na tela inicial com capas, progresso, matérias/tags, status (`Lendo`, `Para revisar`, `Concluído`) e **cache local opcional** de PDFs
- **Grifos em 5 cores semânticas** (Conceito, Fórmula/Exemplo, Dúvida, Importante/Prova, Citação) — por seleção de texto ou **retângulo de área** para fórmulas e PDFs escaneados
- **Notas em Markdown seguro**, status (`Dúvida em aberto`, `Respondida`, `Resumo`, `Cai na prova`) e threads de comentários
- **Flashcards com Revisão Espaçada (SM-2)** e exportação direta para **Anki (`.tsv`)**
- **Roteiro de leitura (Checklist)**, **Bloco de notas lateral (Scratchpad)**, **Pomodoro integrado** com metas/sequência diária e **Leitura em voz alta (TTS local)**
- Exportação do caderno em **Markdown** (Obsidian/Notion/Logseq) e **HTML imprimível**

### Colaboração com Colegas (Local-First)
- **Fingerprint SHA-256** estável por conteúdo (colegas com nomes de arquivo diferentes continuam sincronizados!)
- **Pacotes leves `.nocturna.json`**: exporte e mescle grifos, dúvidas, respostas, marcadores, flashcards e roteiros — sem enviar o PDF e protegendo **notas privadas**
- Filtro por **autor**, **cor** e **status**
- **Deep Links privados (`#doc=...&p=...`)** formatados para compartilhar no WhatsApp ou Discord
- **Modo Monitoria**: oculta notas privadas (`P`) e ativa **ponteiro laser virtual** (`L`) para apresentações em tela compartilhada

### Offline / PWA & Backup
- Instalável como **PWA** (`manifest.webmanifest` + `sw.js`) quando servido via HTTPS / GitHub Pages
- **Backup completo e restauração** da biblioteca, notas e estatísticas na tela inicial ou em Configurações

## Estrutura do Projeto

```text
Nocturna-Libri/
├── index.html                    # Interface principal e CSP
├── manifest.webmanifest          # Configuração PWA
├── sw.js                         # Service Worker (offline real)
├── icons/icon.svg                # Ícone da aplicação
├── css/                          # Módulos CSS (temas, camadas, estudo, responsivo)
├── js/
│   ├── vendor/                   # PDF.js (Mozilla, Apache-2.0)
│   ├── logic/                    # Lógica pura UMD (testável em Node.js)
│   │   ├── spread-math.js        # Spreads, dimensões, normalização e busca
│   │   ├── study-logic.js        # SM-2, Markdown seguro, citações e exportações
│   │   └── collab-logic.js       # Schema .nocturna.json, merge e deep links
│   ├── fingerprint.js            # Hash SHA-256 (com amostragem p/ arquivos > 20 MB)
│   ├── storage.js                # IndexedDB + backup + migração localStorage
│   ├── core.js                   # Estado, eventos, DOM, modais e toasts
│   ├── layers.js                 # textLayer, links seguros, grifos e área
│   ├── render.js                 # Renderização HiDPI + cache LRU
│   ├── layout.js                 # Modos dupla/única/contínuo, zoom e pan
│   ├── page-turn.js              # Animação 3D de virada
│   ├── thumbnails.js             # Miniaturas lazy + Sumário + abas
│   ├── search.js                 # Busca full-text e detecção de PDF escaneado
│   ├── study.js                  # Biblioteca, notas, flashcards, Pomodoro e TTS
│   ├── collab.js                 # Pacotes .nocturna.json, filtros e monitoria
│   ├── loader.js                 # Carregamento PDF, senha e livro de demonstração
│   ├── controls.js               # Atalhos, gestos, drag-and-drop e controles
│   └── app.js                    # Inicialização e registro do PWA
├── tests/                        # Testes unitários (node --test)
└── .github/workflows/ci.yml      # Verificação de sintaxe, testes e deploy Pages
```

## Como Usar

1. **Online / PWA (recomendado):** publique no GitHub Pages (o workflow `.github/workflows/ci.yml` já faz o deploy) ou rode um servidor local:
   ```bash
   python3 -m http.server 8000
   ```
   Acesse `http://localhost:8000` (habilita **Web Worker real** e **PWA offline**).
2. **Direto no disco (`file://`):** também funciona abrindo `index.html` no navegador (com fallback automático do worker do PDF.js).
3. Arraste um `.pdf` ou clique em **Abrir PDF** (ou teste com **Livro de Demonstração**).
4. Para estudar com colegas: cada um abre sua cópia do PDF, exporta **`.nocturna.json`** em *Ferramentas de Estudo* (ou na aba *Notas*) e o colega simplesmente **arrasta o arquivo** sobre o leitor para mesclar.

## Atalhos de Teclado

| Atalho | Ação |
| --- | --- |
| `→` / `Page Down` / `Espaço` | Próxima página |
| `←` / `Page Up` | Página anterior |
| `Home` / `End` | Primeira / última página |
| `G` | Ir para página |
| `Ctrl+F` | Buscar no documento |
| `Ctrl+K` | Paleta de comandos rápidos |
| `B` | Marcar / desmarcar página |
| `M` | Alternar modo (Dupla / Única / Contínuo) |
| `T` | Alternar tema (Creme / Claro / Sépia / Noturno / Alto Contraste) |
| `R` | Girar páginas (+90°) |
| `+` / `-` / `0` / `Ctrl+Scroll` | Aumentar / diminuir / ajustar zoom |
| `F` | Modo Foco |
| `P` | Ocultar / mostrar notas privadas (Monitoria) |
| `L` | Ponteiro laser virtual (Monitoria) |
| `Esc` | Fechar popover, modal, painel ou sair do modo foco |

## Testes

Requer apenas Node.js 22+ (zero dependências):

```bash
node --test tests/*.test.js
```

## Licença

Utiliza PDF.js (Mozilla) sob a licença Apache License 2.0.
