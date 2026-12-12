# Fluxo — REQ 06: Pagamento dos créditos

```mermaid
flowchart TD
    A([Início]) --> B["Provedor de pagamento envia POST /credits/webhooks/payment com externalId"]
    B --> C["ConfirmPaymentService busca a compra por providerReference"]
    C --> D{"Compra encontrada?"}
    D -- "Não" --> E[/"404 Compra não encontrada"/]
    E --> Z([Fim])
    D -- "Sim" --> F{"Compra já está PAID?"}
    F -- "Sim: chamada duplicada" --> G[/"200 OK sem alterar o saldo"/]
    G --> Z
    F -- "Não" --> H["Busca o pacote da compra"]
    H --> I{"Pacote encontrado?"}
    I -- "Não" --> E
    I -- "Sim" --> J["Obtém ou cria o CreditBalance do usuário"]
    J --> K["Credita creditAmount no saldo disponível"]
    K --> L["Marca a Purchase como PAID e registra paidAt"]
    L --> M["Persiste a Purchase e o CreditBalance"]
    M --> N{"Publica Message com buildPurchaseConfirmationMessage"}
    N -- "Sucesso" --> O[/"200 OK"/]
    N -- "Falha: log warn" --> O
    O --> Z
```

> O processamento é idempotente: se a compra já estiver `PAID`, a chamada retorna `200` sem creditar o saldo novamente. O webhook é público e não exige `X-User-Id`; a validação da assinatura do provedor será adicionada na integração real (Task 15). `QUEUE_PROVIDER=memory` não entrega a mensagem; `rabbitmq` publica em `veridit.notifications`. Retry/backoff e idempotência ficam para a Etapa E.
