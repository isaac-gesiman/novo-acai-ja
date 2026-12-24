# Inventário de Assets — Novo Açaí Já

Localização base: `assets/`

## 1. Identidade Visual
- **Arquivo:** `assets/LogoNovoAcaiJa.jpeg`
- **Formato:** JPEG
- **Finalidade:** Logo oficial do Novo Açaí Já (não recriar nem substituir).
- **Observação:** Acesso via `Get-Item` no PowerShell retornou erro de permissão/sincronização do OneDrive; verificar disponibilidade local antes do build de frontend.

## 2. Pacote de Texturas (`assets/texturas_novo_acai_ja_atualizadas/`)
Conforme `LEIA-ME.md`, `manifesto.json` e `variantes.json`, o pacote contém **356 arquivos PNG** (143 amostras procedurais 512x512 para prototipação + 213 silhuetas procedurais simplificadas de peças e farelos com transparência):

| Pasta / Categoria | Quantidade de Arquivos | Uso Previsto no Personalizador |
|---|---|---|
| `acai/` | 6 arquivos PNG | Bases de açaí tradicional (sem canudo) e vitaminas (com canudo) |
| `barras/` | 93 arquivos PNG | Barras de chocolate e variantes (inteiras/pedaços) |
| `bombons/` | 39 arquivos PNG | Bombons inteiros e variantes |
| `coberturas/` | 5 arquivos PNG | Caldas e coberturas líquidas |
| `complementos/` | 12 arquivos PNG | Complementos, farelos e granulados |
| `cremes/` | 10 arquivos PNG | Cremes (ninho, avelã, cupuaçu, etc.) |
| `frutas/` | 10 arquivos PNG | Frutas em pedaços/fatias |
| `oreo_biscoitos/` | 52 arquivos PNG | Oreo, Negresco, cookies, brownie e variantes |
| `outros/` | 36 arquivos PNG | Outros itens e tubetes |
| `wafer/` | 93 arquivos PNG | Wafers (KitKat, Trento, Piraquê, Hershey's, etc.) e variantes |

### Arquivos de Metadados do Pacote
- `assets/texturas_novo_acai_ja_atualizadas/LEIA-ME.md` — Aviso de uso prototípico.
- `assets/texturas_novo_acai_ja_atualizadas/manifesto.json` — Lista oficial dos arquivos base.
- `assets/texturas_novo_acai_ja_atualizadas/variantes.json` — Mapeamento de variantes e silhuetas.

> **Nota:** As texturas são prototípicas (não são fotografias reais de marcas) e exigem revisão visual, sprites próprios e validação de direitos de uso antes da publicação em produção.

## 3. Uso no Catálogo (Etapa 07)
- `apps/api/scripts/generate-catalog-reference.js` lê `manifesto.json` e `variantes.json` e gera `apps/api/src/modules/catalog/catalog-reference.data.ts` com **143 ingredientes**, **213 variantes**, 10 categorias, 4 modelos de produto e 9 tamanhos sugeridos.
- Os nomes de marcas presentes no pacote são usados apenas como referência de cardápio, sem indicar parceria, disponibilidade ou alergênicos; cada loja configura seus próprios itens, preços, disponibilidade e alergênicos pela ficha técnica.
- Nenhuma foto de marca foi incluída ou baixada; o uso de imagens reais de produtos/marcas depende de autorização e revisão de direitos antes de qualquer publicação.
