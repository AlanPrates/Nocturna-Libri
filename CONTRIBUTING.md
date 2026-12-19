# Contribuindo com o Nocturna Libri

O projeto é mantido **sem build obrigatório** para que qualquer colega consiga clonar, editar e testar rapidamente.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Verificações antes de abrir Pull Request

1. Checar sintaxe JavaScript:
   ```bash
   for f in sw.js js/*.js js/logic/*.js; do node --check "$f"; done
   ```
2. Executar testes unitários:
   ```bash
   node --test tests/*.test.js
   ```
3. Se adicionar/remover arquivos estáticos carregados no app, lembre-se de atualizar `APP_SHELL` e incrementar `CACHE_NAME` em `sw.js`.
4. **Regra de segurança:** nunca use `innerHTML` com dados externos (nomes de arquivo, notas, pacotes `.nocturna.json`). Use `textContent` ou `NLStudyLogic.renderSafeMarkdown`.
