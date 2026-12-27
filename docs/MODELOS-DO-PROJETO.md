# Modelos de IA do Projeto Novo Açaí Já

## Objetivo
Este documento é a referência oficial para seleção de modelos de IA no OpenCode durante o desenvolvimento do **Novo Açaí Já**.

O projeto utiliza vários modelos por meio do OpenCode. Cada modelo tem capacidades, limites de uso e provedores diferentes. Esta guia define, para cada etapa, uma ordem de prioridade:

1. **Primeira opção:** melhor modelo para executar a tarefa.
2. **Segunda opção:** substituto quando o primeiro estiver indisponível ou tiver atingido limite.
3. **Terceira opção:** alternativa de outro provedor, preferencialmente gratuita, para garantir continuidade.

A prioridade é uma orientação para o agente ou operador fazer a troca quando necessário. **Não significa troca automática** se o OpenCode não oferecer esse mecanismo.

## Como usar antes de cada tarefa
1. Identifique a etapa atual do projeto (conforme `docs/PROGRESSO.md` e o cronograma de etapas 00–15).
2. Consulte a matriz deste arquivo e localize a etapa correspondente.
3. Confirme os 3 modelos recomendados (IDs completos).
4. Verifique no OpenCode quais modelos estão disponíveis.
5. Use a primeira opção disponível; se estiver indisponível/limitada, use a segunda; se necessário, use a terceira.
6. Preserve todo o contexto e decisões anteriores. Não recomece o que já foi implementado.
7. Antes de editar, analise a estrutura atual dos arquivos.
8. Ao concluir, atualize a documentação de continuidade (seção “Continuidade entre IAs”).

## Modelos disponíveis (lista oficial)

Use **exclusivamente** os modelos abaixo. Não invente outros modelos ou IDs.

### Provedor OpenCode — gratuitos

| Modelo | ID |
|---|---|
| DeepSeek V4.1 Flash Free | `opencode/deepseek-v4.1-flash-free` |
| Muse Ember 1.1 Free | `opencode/muse-ember-1.1-free` |
| Flint 1.1 Free | `opencode/flint-v1.1-free` |
| Hy4.1 Flash Free | `opencode/hy4-flash-free` |
| Iceman Free | `opencode/iceman-free` |
| Nemotron 3.5 Super VL Free | `opencode/nemotron-3.5-super-vl-free` |
| MiMo V2.6 Flash | `opencode/mimo-v2.6-flash-free` |
| Nemotron 3.5 Lightning | `opencode/nemotron-3.5-lightning-free` |
| Big Pickle | `opencode/big-pickle` |

### Provedor Google — Gemini

| Modelo | ID |
|---|---|
| Gemini Helium | `google/gemini-helium` |
| Gemini 4 Neon | `google/gemini-4-neon` |
| Gemini 4 Hydrogen | `google/gemini-4-hydrogen` |
| Gemini 4 Carbon | `google/gemini-4-carbon` |
| Gemini Flash Latest | `google/gemini-flash-latest` |
| Gemini 3.8 Flash | `google/gemini-3.8-flash` |
| Gemini Robotics-ER 2 Preview | `google/gemini-robotics-er-2-preview` |
| Gemini 3.5 Flash Lite | `google/gemini-3.5-flash-lite` |
| Gemini Flash-Lite Latest | `google/gemini-flash-lite-latest` |
| Gemini 3.6 Flash | `google/gemini-3.6-flash` |
| Gemini 3.1 Flash Lite | `google/gemini-3.1-flash-lite` |
| Deep Research Max Preview | `google/deep-research-max-preview-04-2026` |
| Deep Research Preview | `google/deep-research-preview-04-2026` |
| Gemma 4 26B A4B IT | `google/gemma-4-26b-a4b-it` |
| Gemma 4 31B IT | `google/gemma-4-31b-it` |
| Gemini Pro Latest | `google/gemini-pro-latest` |
| Gemini 3.1 Pro Preview Custom Tools | `google/gemini-3.1-pro-preview-customtools` |
| Gemini 3.1 Pro Preview | `google/gemini-3.1-pro-preview` |
| Gemini 3 Flash Preview | `google/gemini-3-flash-preview` |
| Gemini 2.5 Flash-Lite | `google/gemini-2.5-flash-lite` |

## Estratégia geral de seleção

Preferências iniciais (avaliar resultado e disponibilidade real):

- **`google/gemini-pro-latest`**: raciocínio complexo, arquitetura, segurança, integrações sensíveis e revisão.
- **`google/gemini-3.8-flash`**: implementação de funcionalidades, programação e correções com boa velocidade.
- **`opencode/deepseek-v4.1-flash-free`**: principal alternativa gratuita de outro provedor para continuidade.
- **`opencode/muse-ember-1.1-free`**: alternativa para interfaces e componentes visuais.
- **`opencode/mimo-v2.6-flash-free`**: alternativa para tarefas de implementação.
- **`google/gemini-flash-lite-latest` / `google/gemini-2.5-flash-lite`**: documentação e tarefas simples (usar o disponível).

Essas são preferências iniciais, não afirmações de superioridade absoluta. Não escolha por nome: considere capacidade de programação, raciocínio, contexto, qualidade e estabilidade.

## Matriz de modelos por etapa (IDs completos)

| Etapa | Primeira opção | Segunda opção | Terceira opção |
|---|---|---|---|
| Análise do projeto | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Arquitetura geral | `google/gemini-pro-latest` | `google/gemini-3.1-pro-preview` | `opencode/deepseek-v4.1-flash-free` |
| Estrutura de pastas | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/flint-v1.1-free` |
| Banco de dados | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Autenticação e permissões | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Cadastro de clientes | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/mimo-v2.6-flash-free` |
| Cadastro de lojas | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/deepseek-v4.1-flash-free` |
| Cadastro de entregadores | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Catálogo de produtos | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/mimo-v2.6-flash-free` |
| Montagem visual do açaí | `google/gemini-3.8-flash` | `google/gemini-4-neon` | `opencode/muse-ember-1.1-free` |
| Montagem de vitaminas | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/muse-ember-1.1-free` |
| Personalização de adicionais | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/deepseek-v4.1-flash-free` |
| Carrinho de compras | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Checkout | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Mercado Pago | `google/gemini-pro-latest` | `google/gemini-3.1-pro-preview-customtools` | `opencode/deepseek-v4.1-flash-free` |
| Pagamentos das lojas | `google/gemini-pro-latest` | `google/gemini-3.1-pro-preview` | `opencode/deepseek-v4.1-flash-free` |
| Assinaturas das lojas | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Cálculo de entrega | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| GPS e geolocalização | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Rastreamento de pedidos | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/deepseek-v4.1-flash-free` |
| Painel administrativo | `google/gemini-3.8-flash` | `google/gemini-4-neon` | `opencode/muse-ember-1.1-free` |
| Painel das lojas | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/muse-ember-1.1-free` |
| Painel dos entregadores | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/mimo-v2.6-flash-free` |
| Interface do cliente | `google/gemini-3.8-flash` | `google/gemini-4-neon` | `opencode/muse-ember-1.1-free` |
| Responsividade mobile | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/muse-ember-1.1-free` |
| Animações e interações | `google/gemini-3.8-flash` | `google/gemini-4-neon` | `opencode/muse-ember-1.1-free` |
| SEO e indexação | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Notificações | `google/gemini-3.8-flash` | `google/gemini-flash-latest` | `opencode/mimo-v2.6-flash-free` |
| Aplicativo Android | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |
| Segurança | `google/gemini-pro-latest` | `google/gemini-3.1-pro-preview` | `opencode/deepseek-v4.1-flash-free` |
| Testes automatizados | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Correção de bugs | `google/gemini-3.8-flash` | `google/gemini-pro-latest` | `opencode/deepseek-v4.1-flash-free` |
| Otimização de desempenho | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/nemotron-3.5-super-vl-free` |
| Revisão geral | `google/gemini-pro-latest` | `google/gemini-3.1-pro-preview` | `opencode/deepseek-v4.1-flash-free` |
| Preparação para produção | `google/gemini-pro-latest` | `google/gemini-3.8-flash` | `opencode/deepseek-v4.1-flash-free` |

## Regras obrigatórias para troca de modelo

Todo agente que assumir uma tarefa deve:

1. Identificar em qual etapa do projeto está trabalhando.
2. Consultar `docs/MODELOS-DO-PROJETO.md`.
3. Identificar os três modelos recomendados para aquela etapa.
4. Verificar quais estão disponíveis no OpenCode.
5. Se o primeiro estiver indisponível ou limitado, utilizar o segundo.
6. Se o segundo também estiver indisponível, utilizar o terceiro.
7. Preservar todo o contexto e as decisões tomadas pelo agente anterior.
8. Não recomeçar funcionalidades que já estejam implementadas.
9. Não modificar arquivos sem antes analisar sua estrutura atual.
10. Atualizar a documentação de continuidade quando concluir uma etapa.

**Importante:** não tente trocar de modelo automaticamente por meio de funcionalidade inexistente. Informe ao operador quando for necessária troca manual de modelo/sessão.

## Continuidade entre diferentes IAs

Antes de encerrar uma etapa, o agente deve atualizar:

- `docs/PROGRESSO.md`
- `docs/CONTINUACAO.md`
- `docs/MODELOS-DO-PROJETO.md` (somente se houver necessidade real de ajustar recomendações)

O registro de progresso deve informar:
- O que foi concluído.
- O que ainda está pendente.
- Quais arquivos foram criados.
- Quais arquivos foram modificados.
- Quais testes foram executados.
- Quais erros foram encontrados.
- Qual é a próxima tarefa.
- Qual modelo foi utilizado.

O arquivo de continuidade deve explicar como outro agente pode retomar o trabalho sem perder decisões importantes (estado atual, decisões, bloqueios, comandos/testes, próximo passo).

## Regras de qualidade

Nenhum modelo deve:

- Inventar funcionalidades já existentes.
- Apagar código funcional sem justificativa.
- Substituir tecnologias sem autorização.
- Ignorar regras de negócio.
- Colocar credenciais ou chaves secretas no código.
- Considerar testes concluídos sem executá-los.
- Alterar integrações financeiras sem verificar seus fluxos.
- Criar dados fictícios como se fossem dados reais de produção.

A prioridade é preservar a integridade do projeto.

## Observações operacionais

- Se a tarefa misturar etapas (ex.: segurança + checkout), priorize o modelo da etapa mais sensível/crítica.
- Para documentação simples, pode-se usar um modelo leve disponível, mas mantendo revisão técnica quando houver impacto de segurança/negócio.
- Se nenhum dos 3 modelos recomendados estiver disponível, escolha o modelo disponível mais próximo da natureza da tarefa (raciocínio/implementação/UI) dentro da lista oficial e registre a decisão em `docs/CONTINUACAO.md`.
- Sempre respeitar `AGENTS.md`, `docs/REGRAS-OBRIGATORIAS.md` e o estado real em `docs/PROGRESSO.md`.

## Confirmação de IDs

Os IDs desta matriz e das tabelas de modelos foram conferidos com a lista oficial fornecida nesta tarefa (OpenCode gratuitos + Google Gemini). Nenhum ID fora da lista foi incluído.
