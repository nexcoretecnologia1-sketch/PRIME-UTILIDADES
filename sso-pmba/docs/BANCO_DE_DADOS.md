# GPE — Estrutura do Banco de Dados (Supabase / PostgreSQL)

Script completo e idempotente: [`supabase/schema.sql`](../supabase/schema.sql).

## Diagrama de relacionamentos

```mermaid
erDiagram
  opm ||--o{ usuarios : "administrador, chefe, auxiliares"
  opm ||--o{ usuarios_convites : "convites pendentes"
  opm ||--o{ postos_graduacoes : "precedência (peso)"
  opm ||--o{ setores : ""
  opm ||--o{ tipos_afastamento : ""
  opm ||--o{ policiais : "Pecúlio"
  opm ||--o{ modelos_documentos : ""
  opm ||--o{ documentos_emitidos : "numeração de controle"
  opm ||--o{ controle_numeracao : "sequência por ano"
  postos_graduacoes ||--o{ policiais : "posto_id / subst_posto_id"
  setores ||--o{ policiais : "setor_id"
  policiais ||--o| assinaturas_pin : "PIN (hash bcrypt)"
  policiais ||--o{ ferias : "3 opções -> programação"
  policiais ||--o{ afastamentos : ""
  tipos_afastamento ||--o{ afastamentos : ""
  policiais ||--o{ policiais : "subst_titular_id"
  opm ||--o{ entregas_lotes : ""
  entregas_lotes ||--o{ entregas_itens : "contemplados"
  policiais ||--o{ entregas_itens : "carimbo eletrônico"
  policiais ||--o{ documentos_emitidos : "certidões"
```

## Tabelas

| Tabela | Finalidade | Campos-chave |
|---|---|---|
| `opm` | Unidade e **padrão único de documentos** | sistema_sigla/nome (editáveis), CPR, nome oficial, sigla, endereço, contatos, `logo_url`, `brasao_url`, comandante e chefe da P1, `cet_percentuais[]`, `portal_token`, `tv_token`, `tv_ativo`, `rodape_texto` |
| `usuarios` | Vincula o login (Supabase Auth) à OPM e ao perfil | `perfil` = admin (Administrador) / chefe (Chefe do Setor) / auxiliar / pm, `ativo`, `email`, `policial_id` |
| `usuarios_convites` | Convites do Administrador | `email` (único, minúsculo), `nome`, `perfil`; consumido por `aceitar_convite()` |
| `postos_graduacoes` | Hierarquia editável | `sigla`, `peso` (menor = mais alto), `ativo` |
| `setores` | Locais de trabalho configuráveis | Pelotão, Sede, P1, P3, P4, SPO, Guarnição/VTR… |
| `tipos_afastamento` | Categorias dinâmicas | `status_resultante` (vai para o Pecúlio), `cor`, `sistema` |
| `policiais` | **Pecúlio Digital** | dados pessoais/funcionais, endereço, CNH (nº, categoria, validade), TAF, **CET** (sim/não, %, portaria, viatura), **Substituição** (cargo, posto equivalente, titular, período, portaria), `situacao_cadastro` (aprovado / aguardando_conferencia), `origem` |
| `assinaturas_pin` | Assinatura eletrônica | `pin_hash` (bcrypt), `tentativas`, `bloqueado_ate`. **Sem políticas RLS: o navegador não acessa** |
| `ferias` | Plano anual | `exercicio`, `parcelamento`, `opcoes` (jsonb, 3 meses), `opcao_escolhida` (1–3 ou 0 = alternativa), `data_inicio`, `dias`, `data_fim` (calculada), `justificativa`, `boletim`, `status` |
| `afastamentos` | Licenças, cursos e outros | `tipo_id`, início, fim, `data_retorno` (calculada), `boletim` |
| `entregas_lotes` | Protocolo digital | título, item, quantidade, data, status |
| `entregas_itens` | Contemplado + **carimbo** | `assinado_em`, `hash` SHA-256, `carimbo` jsonb (posto, nome, matrícula, data/hora), `canal` |
| `modelos_documentos` | Certidões editáveis | `codigo`, `titulo`, `corpo` com `{{VARIAVEIS}}` |
| `controle_numeracao` / `documentos_emitidos` | Numeração 0001/AAAA e histórico | tipo, título, formato, policial, emissor |

**View** `v_efetivo_ordenado`: efetivo com `ordem` pela regra de ouro (peso do posto → admissão → nascimento → nome).

## Funções (RPC)

| Função | Quem usa | O que faz |
|---|---|---|
| `criar_opm_inicial(nome, sigla)` | primeiro login | Cria a OPM (com postos PMBA, setores, tipos e modelos via trigger) e torna o usuário Administrador |
| `aceitar_convite()` | login de convidado | Vincula o usuário (e-mail confirmado) à OPM e ao perfil do convite |
| `tv_painel(token)` | anônimo (TV) | Resumo do efetivo para o Modo TV: totais por status, posto e setor, aniversariantes, férias e retornos |
| `portal_info(token)` | anônimo | Dados públicos da OPM + postos + setores para o formulário |
| `portal_acessar(token, matrícula, cpf)` | anônimo | Devolve o cadastro, as férias e as entregas pendentes do próprio PM |
| `portal_enviar(token, dados)` | anônimo | Insere/atualiza o PM como **Aguardando Conferência RH**, grava o PIN (bcrypt) e as 3 opções de férias |
| `assinar_recebimento(item, pin)` | operador (terminal) | Valida o PIN e grava o carimbo com hash |
| `portal_assinar(token, mat, cpf, item, pin)` | anônimo | Assinatura pelo link individual |
| `redefinir_pin(policial, pin)` | operador | PIN temporário |
| `registrar_documento(tipo, título, formato, policial)` | operador | Próximo número de controle |
| `atualizar_status_funcional()` | trigger + pg_cron diário | Programado → Em Férias → Concluído; status do Pecúlio pelo afastamento vigente |

## Segurança

- **RLS** em todas as tabelas: cada usuário só vê a **própria OPM** (`current_opm_id()`); o perfil `pm` só lê os próprios registros.
- **Perfis** (usuário precisa estar `ativo`):

  | Ação | Administrador | Chefe do Setor | Auxiliar |
  |---|:-:|:-:|:-:|
  | Ler, incluir e alterar dados do RH (Pecúlio, férias, afastamentos, entregas, modelos, tipos) | ✔ | ✔ | ✔ |
  | Excluir esses registros (`pode_excluir()`) | ✔ | ✔ | — |
  | Configurações da OPM, postos, setores, Portal e Modo TV (`is_admin()`) | ✔ | — | — |
  | Usuários, convites e histórico de documentos | ✔ | — | — |

- O trigger `t_usuarios_guarda` impede ficar sem Administrador ativo e impede mover usuários entre OPMs.
- `_status_manual()`: a automação de status mantém À Disposição, Agregado, Reserva Remunerada e Inativo quando não há afastamento/férias vigente.
- O PIN nunca sai do banco. Após 5 erros, a assinatura fica bloqueada por 15 minutos.
- O trigger `t_protege_carimbo` impede gravar assinatura/hash fora da função de assinatura.
- Storage: `fotos` é **privado** (URLs assinadas por 8 h; o portal só pode *enviar* para `pendentes/<opm>/`). `institucional` (logo e brasão) é público.
