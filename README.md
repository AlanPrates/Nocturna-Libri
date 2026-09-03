# Nocturna Libri

Leitor de livros e documentos PDF com interface elegante e imersiva.

## Funcionalidades

- Leitura de PDFs com visualização de página dupla
- Animação 3D de virada de página
- Miniaturas de navegação
- Zoom in/out com ajuste automático
- Modo foco para leitura concentrada
- Tela cheia
- Salva automaticamente a posição de leitura
- Suporte a gestos de deslize (touch)
- 100% offline e privado

## Estrutura do Projeto

```
books/
├── index.html              # Arquivo principal HTML
├── css/
│   ├── styles.css          # Arquivo principal (imports dos módulos)
│   ├── base.css            # Reset, variáveis e estilos do body
│   ├── desk.css            # Escritaninha, iluminação e objetos de cenário
│   ├── welcome.css         # Tela inicial e área de seleção de PDF
│   ├── book.css            # Palco do livro, páginas e animação 3D
│   ├── controls.css        # Barra de controles inferior
│   ├── thumbnails.css      # Painel lateral de miniaturas
│   ├── loading.css         # Loading overlay, toast e diálogos
│   ├── focus.css           # Estilos do modo foco
│   └── responsive.css      # Media queries para telas pequenas
├── js/
│   ├── app.js               # Entrada principal (documenta a ordem de carregamento)
│   ├── core.js              # Estado, referências de DOM e utilitários (window.NL)
│   ├── render.js            # Renderização de páginas (canvas)
│   ├── layout.js            # Ajuste de layout e zoom
│   ├── page-turn.js         # Animação 3D de virada de página
│   ├── thumbnails.js        # Painel de miniaturas
│   ├── loader.js            # Carregamento de documentos PDF
│   ├── controls.js          # Gestos, interações e controles
│   └── vendor/
│       ├── pdf.min.js       # Biblioteca PDF.js (Mozilla)
│       └── pdf.worker.js    # Worker do PDF.js
└── README.md               # Este arquivo
```

## Como Usar

1. Abra o arquivo `index.html` em um navegador moderno
2. Arraste um arquivo PDF ou clique em "Abrir PDF"
3. Use os controles na parte inferior para navegar

## Atalhos de Teclado

| Tecla | Ação |
|-------|------|
| `→` | Próxima página |
| `←` | Página anterior |
| `Page Down` | Próxima página |
| `Page Up` | Página anterior |
| `Escape` | Fechar diálogos/sair do modo foco |
| `Ctrl + Scroll` | Zoom in/out |

## Tecnologias

- HTML5
- CSS3 (com variáveis CSS e animações)
- JavaScript Vanilla
- PDF.js (Mozilla) - biblioteca para renderização de PDF

## Licença

Projeto utiliza PDF.js sob a licença Apache License 2.0.
