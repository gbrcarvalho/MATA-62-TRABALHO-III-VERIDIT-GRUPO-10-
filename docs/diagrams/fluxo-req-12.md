# Fluxo — REQ 12: Listar Registros

```mermaid
flowchart TD
    A1(["Requisição chega ao Serviço de Registros"]) --> A2{"Cabeçalho X-User-Id presente?"}
    A2 -- "Não" --> A3[/"401 Não autenticado"/]
    A2 -- "Sim" --> A4{"page informada e numérica?"}
    A4 -- "Não" --> A5[/"400 Requisição inválida"/]
    A4 -- "Sim" --> A6["Ler userId, page, pageSize (padrão 10) e status opcional"]
    A6 --> A7["Repositório filtra por userId e, se informado, por status"]
    A7 --> A8["Ordenar por startedAt, mais recente primeiro"]
    A8 --> A9["Paginar o resultado filtrado (total = quantidade filtrada)"]
    A9 --> A10["Mapear para o DTO enxuto: recordId, title, startedAt, finishedAt e status"]
    A10 --> A11[/"200 { items, page, pageSize, total }"/]
```
