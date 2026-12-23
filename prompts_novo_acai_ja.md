# Novo Açaí Já — prompts de implementação

Use um arquivo por vez no agente de programação, na ordem indicada. Este é um roteiro reconstruído com as especificações disponíveis; não é uma cópia literal do prompt anterior. Os preços de produtos e ingredientes são definidos por cada loja. O pacote de texturas é prototípico e precisa de revisão visual antes da produção.

## Como usar
1. Abra o projeto no agente e extraia as texturas em uma pasta de assets.
2. Envie 00 e depois 01–15, um por vez.
3. Peça ao agente para registrar o progresso em docs/PROGRESSO.md e ler esse arquivo ao continuar.
4. Não execute todas as etapas simultaneamente sobre os mesmos arquivos.

## Continuação curta
Leia AGENTS.md e docs/PROGRESSO.md. Continue a próxima etapa pendente sem refazer as concluídas. Execute os testes pertinentes e atualize o progresso.


# 00 — Regras gerais

Leia AGENTS.md e docs antes de alterar o projeto. Trabalhe por etapas, preserve funcionalidades existentes, não substitua código funcional por mocks. Implemente backend real antes da interface; não declare concluído sem testes. Registre decisões, migrações, variáveis de ambiente e pendências em docs. Não exponha segredos. Interface em português brasileiro, valores BRL, fuso configurável, sem emojis e sem aparência genérica de IA. Use o logotipo fornecido pelo proprietário e identidade roxa. Não invente credenciais, preços de produtos ou integrações funcionando. Se faltar credencial, implemente adaptador e documente o bloqueio.

# 01 — Arquitetura e banco

Inspecione o repositório e proponha arquitetura modular antes de implementar. Marketplace multi-loja Novo Açaí Já: usuários, papéis, lojas, membros, endereços, horários, áreas de entrega, entregadores, documentos, catálogo, tamanhos, grupos de adicionais, ingredientes, preços, pedidos, itens, pagamentos, assinaturas, eventos e auditoria. Use banco relacional com migrações, integridade referencial, transações, valores monetários em centavos e isolamento por loja. Documente API e estados. Escolha tecnologias compatíveis com o projeto existente; não reescreva sem necessidade.

# 02 — Autenticação e permissões

Implemente cadastro e login reais, recuperação de senha, sessões seguras e controle de acesso por papéis: cliente, lojista, entregador e administrador. Verifique autorização no servidor em cada recurso; lojista só acessa sua loja. Valide entradas, trate erros sem expor dados, registre eventos e teste isolamento entre lojas. Consentimento e privacidade conforme LGPD.

# 03 — Cadastro e gestão de lojas

Permita que lojas solicitem cadastro e aguardem aprovação administrativa. Cada loja administra seus próprios produtos, tamanhos, ingredientes, preços, adicionais, horários, estoque e taxa de entrega. Estados: pendente, aprovada, suspensa, rejeitada. Apenas lojas aprovadas e habilitadas recebem pedidos. Não imponha preços globais. Implemente painel e histórico de alterações.

# 04 — Entregadores

Cadastro de entregador com CNH e foto de perfil como únicos arquivos solicitados no fluxo inicial. Não exija upload separado de CPF ou CRLV nesse fluxo. Solicite apenas dados necessários e verifique requisitos legais aplicáveis antes de habilitar entregas; foto da CNH não equivale a validação oficial. Aprovação administrativa, acesso restrito aos documentos, armazenamento privado, retenção definida e exclusão conforme legislação. Entregador aceita ou recusa entregas e acompanha apenas seus pedidos.

# 05 — Pagamentos e assinatura

Somente lojas pagam a plataforma: R$ 50/mês ou R$ 500/ano, com 30 dias gratuitos após aprovação. Sem comissão sobre vendas. Valor da venda pertence à loja; taxa de entrega ao entregador quando o provedor suportar repasse direto. Verifique documentação oficial do provedor sobre split, onboarding, taxas e restrições; não simule repasse real. Separe assinatura de pagamento de pedido, valide webhooks, idempotência e conciliação. Documente credenciais e limites de sandbox. Nunca armazene dados de cartão.

# 06 — Catálogo e ingredientes

Catálogo configurável por loja: produtos, tamanhos, preços, limites de adicionais, disponibilidade e regras de combinação. Inclua açaí tradicional, vitaminas, frutas, cremes, caldas, complementos e todos os ingredientes do arquivo manifesto.json do pacote de texturas. Inclua também variações de biscoitos Oreo, Negresco, wafers, barras, bombons, tubetes, cookies e brownie. Nomes comerciais são referências de catálogo, não alegações de parceria; não invente sabores disponíveis. Cada loja ativa e precifica seus itens. Registre alergênicos conforme ficha fornecida pela loja, sem inferir pela marca.

# 07 — Montador visual de açaí

Monte copo dinamicamente conforme tamanho e ingredientes. Tamanhos incluem 1 L, 1.200 ml, 1.500 ml, 1.700 ml e 2 L, além dos tamanhos cadastrados pela loja. Alterar tamanho deve mudar proporções e volume visual do recipiente, não apenas rótulo. Açaí tradicional sem canudo; vitamina com canudo e mistura homogênea. Para tradicional, camadas e pedaços visíveis; ingredientes escolhidos preenchem progressivamente o copo. Diferencie cobertura líquida, creme, fruta, farelo, pedaços e bombons inteiros. Oreo inteiro, quebrado ou triturado; mini Oreo inteiro no topo. Use texturas do pacote como protótipos, com sprites e máscaras próprios para representação realista; não estique uma textura para fingir pedaços. Não use fotos de marca sem autorização. Permita remover itens, atualizar preço e manter estado acessível.

# 08 — Geolocalização e rotas

Use OpenStreetMap e Leaflet no mapa, PostGIS para consultas espaciais, OSRM para rotas e Nominatim para geocodificação respeitando políticas de uso e limites. Não substitua por Google Maps. Configure serviços e atribuição, cache e provedores de produção adequados. Calcule distância por rota e taxa configurada pela loja; valide área de entrega. GPS do entregador somente durante entrega ativa, com consentimento e acesso restrito; interrompa rastreamento ao finalizar ou cancelar.

# 09 — Pedidos e entrega

Implemente carrinho por loja, cálculo de preços no servidor, snapshot dos itens, adicionais e taxas, confirmação, pagamento e acompanhamento. Estados consistentes: aguardando pagamento, recebido, aceito, preparando, pronto, em entrega, entregue, cancelado. Defina transições autorizadas, cancelamento, reembolso e atribuição de entregador. Evite pedidos duplicados e atualizações concorrentes. Mostre histórico e estimativas sem prometer horários exatos.

# 10 — Administração

Painel administrativo para aprovar lojas e entregadores, gerenciar assinaturas, acompanhar pedidos, resolver disputas e auditar ações. Acesso por permissões, sem expor documentos a usuários não autorizados. Relatórios separem receita de assinaturas do volume de vendas das lojas; não contabilize vendas como receita da plataforma.

# 11 — Frontend web

Implemente interface responsiva de cliente, lojista, entregador e administrador conectada à API real. Catálogo por loja, busca, carrinho, checkout, montador visual e acompanhamento. Trate carregamento, erro, vazio e acessibilidade por teclado. Identidade roxa, logotipo fornecido, sem emojis. Não apresente botões sem função nem dados fictícios como reais.

# 12 — Aplicativo Android

Crie aplicativo Android para clientes e entregadores conforme arquitetura existente, reutilizando API e regras de negócio. Login, catálogo, montador, carrinho, checkout e acompanhamento; para entregadores, disponibilidade, aceite e entrega. Solicite permissões mínimas, localização apenas em entrega ativa, com indicação visível e encerramento ao concluir. Documente compilação e configuração de ambientes.

# 13 — Notificações e recursos complementares

Implemente notificações de status, avaliações e cupons configuráveis por loja, com regras de validade e limites. Avaliações vinculadas a pedidos concluídos; cupons validados no servidor. Evite notificações duplicadas e respeite preferências. Não invente integração de push sem configuração.

# 14 — Design e SEO

Finalize identidade visual roxa, hierarquia tipográfica, contraste, responsividade e acessibilidade. Use logotipo fornecido, sem emojis, sem estética genérica. SEO para páginas públicas de lojas e produtos, metadados, URLs canônicas e dados estruturados válidos. Não indexe painéis privados nem dados pessoais.

# 15 — Testes e implantação

Execute testes unitários, integração e ponta a ponta para cadastro, aprovação, isolamento de lojas, preços, assinatura, pedidos, pagamentos, rotas e montador. Teste falhas e concorrência. Documente execução local, migrações, variáveis, backup, monitoramento e implantação. Não afirme que serviços externos estão ativos sem validação. Entregue checklist do que foi implementado, testado e ainda depende de credenciais ou revisão.
