# Regras Obrigatórias — Novo Açaí Já

Estas regras comerciais e funcionais não podem ser alteradas arbitrariamente:

## Modelo de Negócio e Assinaturas
- A plataforma **não cobra comissão** sobre os produtos vendidos.
- A plataforma recebe receita exclusivamente por meio das **assinaturas das lojas**.
- Planos de assinatura para lojas: **R$ 50/mês** ou **R$ 500/ano**.
- Lojas aprovadas recebem **30 dias gratuitos de teste** após a aprovação.
- **Clientes e entregadores não pagam assinatura.**

## Lojas, Catálogo e Preços
- Cada loja define seus próprios produtos, ingredientes, tamanhos, adicionais, estoque, horários, área de entrega, taxa de entrega e preços.
- Não impor preços globais.
- Apenas lojas **aprovadas e habilitadas** podem receber pedidos.
- O valor da venda dos produtos pertence à loja.
- O valor da taxa de entrega deve ser direcionado ao recebedor correspondente, conforme a modalidade e os recursos reais do provedor de pagamento.

## Personalizador Visual de Açaí
- **Açaí tradicional nunca utiliza canudo.**
- **Vitamina sempre utiliza canudo** e mistura homogênea.
- Tamanhos familiares (ex.: 1 L, 1.200 ml, 1.500 ml, 1.700 ml, 2 L) precisam de recipientes com proporções visuais próprias.
- O personalizador deve apresentar **preenchimento progressivo** conforme os ingredientes escolhidos.
- Alergênicos devem ser registrados conforme ficha fornecida pela loja, sem inferência pela marca.

## Segurança, Pedidos e Privacidade (LGPD)
- O backend é responsável por validar preços, quantidades, permissões, isolamento por loja e transições de estado dos pedidos.
- Valores monetários devem ser armazenados e calculados em **centavos** (inteiros).
- Pedidos antigos devem preservar o **snapshot** dos valores, itens e personalizações do momento da compra.
- A localização (GPS) do entregador só pode ser acompanhada **durante uma entrega ativa**, com consentimento e acesso restrito, sendo interrompida ao finalizar ou cancelar.
- No cadastro inicial de entregador, solicitar apenas **CNH e foto de perfil** como arquivos de upload (não exigir upload separado de CPF ou CRLV nesse fluxo), com armazenamento privado, acesso restrito, retenção definida e exclusão conforme legislação.
- Nunca armazenar dados de cartão de crédito.
