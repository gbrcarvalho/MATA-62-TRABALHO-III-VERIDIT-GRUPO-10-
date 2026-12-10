# Desvio da ADR-006: registros compartilhados entre Captura e Registros

- Status: Ativo
- ADR desviada: [ADR-006 — Banco de dados compartilhado com esquema por domínio](../adrs/ADR006.md)
- Relacionadas: ADR-003 (disponibilidade), ADR-005 (arquitetura baseada em serviços)

## Contexto

A ADR-006 exige que cada serviço acesse apenas o seu próprio esquema, por meio de um usuário de banco próprio. O Serviço de Captura precisa gravar o registro em andamento, a conclusão e a falha, mas o registro é de domínio do Serviço de Registros.

A ADR-003 exige que o caminho de captura não dependa de outros serviços para persistir os dados da captura, e que o fluxo possa ser concluído independentemente do estado dos demais serviços. Se a Captura chamasse o Registros por HTTP, uma indisponibilidade do Registros faria a captura perder dados ou ficar presa.

## Decisão desviada

- O registro de captura fica em um armazenamento compartilhado, `apps/records/database/records.json` (inicializado a partir de `seed.json`).
- O Serviço de Captura **lê e escreve** nesse armazenamento.
- O Serviço de Registros **somente lê**, relendo o arquivo a cada requisição. O código do Registros não tem método de escrita.
- Não há usuário de banco próprio por serviço: a separação é feita apenas pelo código.

## Motivo

- Permitir que a Captura conclua a persistência sem depender do Registros (ADR-003).
- Manter uma única fonte de verdade para os registros, sem replicação entre serviços.

## Riscos

- **Escrita concorrente.** Duas escritas simultâneas podem perder atualizações, e no Windows o `rename` pode falhar com `EPERM`/`EBUSY` se o arquivo estiver aberto para leitura.
- **Escala.** O arquivo só é consistente com uma instância de cada serviço no mesmo host. Isso contraria a ADR-003, que pede serviços replicados e escalados separadamente.
- **Permissão.** A regra "Registros não escreve" depende de código e revisão, não de permissão de banco como pede a ADR-006.
- **Corrupção.** Um JSON inválido impede a leitura pelo Registros até ser corrigido.

## Mitigação

- Mutex em processo na Captura para leitura-modificação-escrita.
- Escrita atômica (arquivo temporário e `rename`), com retry para `EPERM`/`EBUSY` nos dois serviços.
- Registros responde `503` se a leitura falhar após as tentativas, em vez de servir dados parciais.
- Testes de concorrência e de leitura durante escrita.
- Documentação do limite de instância única nos READMEs e no `AGENTS.md` raiz.

## Condição de saída

Migrar o armazenamento para o banco relacional único previsto na ADR-006, com um esquema `registros` acessado pela Captura (leitura e escrita) e um esquema `registros` acessado pelo Registros por usuário de banco somente leitura. Enquanto isso não ocorrer, o desvio permanece ativo.
