# AGENTS.md — Instruções Permanentes do Projeto Novo Açaí Já

Este arquivo define as regras permanentes de trabalho para qualquer agente de programação neste repositório.

## Regras de Execução
1. **Leia antes de agir:** Antes de implementar qualquer tarefa, leia este `AGENTS.md` e os documentos relevantes em `docs/` (especialmente `docs/REGRAS-OBRIGATORIAS.md` e `docs/PROGRESSO.md`). Antes de iniciar qualquer etapa, consulte tamb?m `docs/MODELOS-DO-PROJETO.md` para escolher o modelo de IA recomendado e registrar a troca quando houver limite/indisponibilidade.
2. **Trabalhe por etapas:** Siga a ordem das etapas (`00` a `15`). Não antecipe etapas futuras sem autorização explícita do proprietário.
3. **Preserve o que já existe:** Examine o código e os arquivos existentes antes de editar. Não apague arquivos ou funcionalidades sem necessidade.
4. **Backend real antes da interface:** Implemente regras de negócio, banco de dados e APIs reais antes de conectar o frontend. Nunca substitua integrações reais por simulações ou dados fictícios como solução definitiva.
5. **Segurança e validação no servidor:** Nunca confie apenas em validações do frontend. Valide preços, quantidades, permissões, isolamento por loja e estados de pedidos sempre no servidor. Nunca exponha segredos, credenciais ou documentos privados.
6. **Credenciais externas:** Se faltar uma credencial externa, implemente o adaptador/estrutura preparada e documente o bloqueio em `docs/INTEGRACOES.md` e `docs/PROGRESSO.md`. Não invente credenciais.
7. **Testes obrigatórios:** Não declare uma etapa concluída sem executar os testes pertinentes e corrigir eventuais falhas.
8. **Atualize a documentação:** Ao concluir ou avançar uma etapa, atualize `docs/PROGRESSO.md`, `docs/DECISOES-TECNICAS.md` e os demais documentos afetados.
9. **Identidade e idioma:** Interface em português brasileiro (pt-BR), valores em BRL (centavos no banco), fuso configurável, identidade roxa, uso da logo oficial em `assets/LogoNovoAcaiJa.jpeg`, sem emojis e sem aparência genérica de IA.

## Documentos de Referência
- `docs/REGRAS-OBRIGATORIAS.md`: Regras comerciais e funcionais inegociáveis.
- `docs/ARQUITETURA.md`: Arquitetura modular e stack tecnológica.
- `docs/BANCO-DE-DADOS.md`: Modelo relacional, migrações e isolamento por loja.
- `docs/ASSETS.md`: Inventário da logo oficial e das texturas em `assets/`.
- `docs/INTEGRACOES.md`: Serviços externos (pagamentos, mapas, geocodificação, rotas).
- `docs/PROGRESSO.md`: Acompanhamento real do desenvolvimento.
- `docs/DECISOES-TECNICAS.md`: Registro de decisões técnicas e justificativas.
- `docs/MODELOS-DO-PROJETO.md`: Guia oficial de seleção de modelos de IA por etapa (prioridade e troca).
- `docs/CONTINUACAO.md`: Estado atual para retomada por outro agente/modelo.
- `docs/etapas/`: Registros e especificações por etapa.
