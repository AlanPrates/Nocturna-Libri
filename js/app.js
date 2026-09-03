/* ==========================================================================
   Nocturna Libri - Entrada principal (main)
   Os módulos são carregados via script tags em index.html, na ordem correta.
   Este arquivo serve como ponto central documentando a ordem de carregamento:

     1. vendor/pdf.min.js    -> biblioteca PDF.js (pdfjsLib)
     2. vendor/pdf.worker.js -> worker do PDF.js
     3. core.js              -> estado, referências de DOM e utilitários (window.NL)
     4. render.js            -> renderização de páginas
     5. layout.js            -> ajuste de layout e zoom
     6. page-turn.js         -> animação 3D de virada de página
     7. thumbnails.js        -> painel de miniaturas
     8. loader.js            -> carregamento de documentos
     9. controls.js          -> gestos, interações e controles

   Cada módulo se inicializa automaticamente ao ser carregado.
   ========================================================================== */
