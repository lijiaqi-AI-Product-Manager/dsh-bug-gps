![BugGPS · Record the bug. Verify the fix. · 录下问题，按原预期复核修复。](../media/buggps-hero.webp)

[![GitHub release](https://img.shields.io/github/v/release/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=24bfa5)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/latest) [![npm version](https://img.shields.io/npm/v/dsh-bug-gps?logo=npm&color=24bfa5)](https://www.npmjs.com/package/dsh-bug-gps) [![CI](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml) [![CLI Node 20 or newer](https://img.shields.io/badge/CLI_Node-%E2%89%A520-43853d?logo=node.js)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/installation.md) [![DSH host matrix](https://img.shields.io/badge/DSH-2_tested_hosts-0d9488)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/host-compatibility.md) [![MIT license](https://img.shields.io/github/license/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=3b82f6)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/LICENSE)

[安装 / Install](../installation.md) · [演示 / Demo](../media/buggps-demo.gif) · [Relatório de exemplo](../media/verification.en.html)

# BugGPS · dsh-bug-gps

[简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md)

**Registre o problema. Verifique a correção com a expectativa original.**

O BugGPS funciona na linha de comando e no DeepSeek Harness. Grave o problema no navegador, informe o resultado esperado e confira a correção usando uma cópia independente do código original.

## Experimentar o exemplo

Comece em uma pasta vazia com Node.js 20 ou superior, Git e Edge ou Chrome instalados. A CLI funciona sem o DSH.

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps demo cart --run --lang en
npx --no-install buggps status --repo cart --id coupon --require-verified
```

O carrinho mostra 17 dólares em vez de 18. O script aplica uma correção predefinida em um novo repositório Git e executa novamente o código original. Abra `cart/.buggps/reports/coupon.html` offline. Se `cart` já existir, escolha outro nome.

[Relatório de exemplo (HTML)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/raw/refs/heads/main/docs/media/verification.en.html) · [PNG](../media/verification.en.png) · [MP4](../media/buggps-demo.mp4) · [JSON](../media/demo-run.json)

![BugGPS](../media/buggps-demo.gif)

A demonstração usa um script para operar o exemplo incluído, que contém um defeito intencional, e aplica alterações preparadas. As páginas e saídas são reais, mas os quadros foram editados: a duração do vídeo não representa o tempo da tarefa. Cartões de resultado, cursor e legendas são elementos de apresentação.

`inspect` examina os dados sem iniciar o aplicativo. `report` mostra as execuções salvas. `status --require-verified` também confere o código atual e retorna um erro se as evidências estiverem incompletas.

```sh
npx --no-install buggps doctor --standalone --repo cart
npx --no-install buggps inspect --repo cart --case cart/coupon.json
npx --no-install buggps report --repo cart --id coupon --out report.html --lang en
```

**2.1** · Selecione o alvo com Enter ou Espaço e desfaça até dez edições das expectativas. Filtre os itens pendentes no terminal ou no relatório. O avaliador da versão 2.0 foi mantido.

`npx --no-install buggps status --repo cart --attention --lang en`

**1.x → 2.1.0** · `buggps.oracle/v12`

Preserve os casos antigos. Reproduza a falha no código original e salve o caso com um novo identificador. Após atualizar, refaça as gravações antigas. O bloqueio confere o texto, os valores e a visibilidade capturados. Ações em quadros ou outras abas deixam a gravação incompleta.

## Carregar o plugin no DSH

Os testes no Windows usaram dois ambientes DSH reais sem interface gráfica e respostas de modelo predefinidas. [DSH 0.2.1-rc.5 / 0.3.0-rc.4](../host-compatibility.md) · [2.1.0](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) · [CLI / DSH](../installation.md)

Para carregar com `dsh plugin`, também é necessário **pnpm ≥10** no PATH.

```sh
dsh plugin --profile PROFILE add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile PROFILE --dump-config
```

Substitua `PROFILE` pelo perfil realmente usado e o caminho pela localização absoluta do arquivo baixado. Reinicie essa instância do DSH e chame `buggps_status` no projeto. Uma entrada de configuração não prova que as ferramentas foram carregadas.

O aplicativo desktop e a CLI podem usar perfis diferentes. Instalar em `web` não confirma a instalação no desktop. Confira a versão DSH incluída e o perfil real antes de usar o gerenciador de plugins. O fluxo da CLI oficial rc.5 foi executado; a instalação no desktop ainda não concluiu sua aceitação independente.

![BugGPS 流程示意 / Workflow illustration: Record → Lock → Fix → Replay → Original-code control.](../media/buggps-workflow.webp)

## Como funciona

1. **Registrar:** salvar ações, configurações do navegador e expectativas explícitas. Pontos de controle preservam estados intermediários; etapas essenciais permanecem ao encurtar.
2. **Fixar:** iniciar o aplicativo com o comando `serve` salvo e reproduzir a mesma falha três vezes por padrão.
3. **Corrigir:** o DSH altera o código do aplicativo usando sua configuração existente.
4. **Verificar:** reproduzir a gravação completa três vezes por padrão, nas condições originais. Uma versão de referência independente também precisa reproduzir a falha original para obter `VERIFIED`.

## Entender o resultado

| Resultado | Significado |
|---|---|
| `VERIFIED` | As verificações passam e uma nova execução da referência reproduz a falha original. |
| `PASSED_UNBOUND` | As verificações passam em um servidor externo cujo código não pode ser associado ao patch. |
| `NEEDS_REVIEW` | Exige análise: gatilho desativado, apenas condições de ausência, mudança de localizador ou avaliador, ou referência não reproduzida. |
| `STILL_FAILING / DIFFERENT_FAILURE` | A falha original persiste ou outro sintoma ou ponto de controle falha. |
| `TEST_INVALID / ENV_BLOCKED` | Definição de teste inválida ou ambiente bloqueado; não é uma reprodução bem-sucedida. |
| `FLAKY / STALE / CASE_TAMPERED` | Resultados inconsistentes, código alterado durante a verificação ou evidências fixadas modificadas. |
| `NO_CODE_CHANGE` | Código sem alterações desde a fixação. Continuar a correção solicitada; se o pedido for apenas verificar, informar que não houve mudanças. |
| `BUDGET_EXHAUSTED / ABORTED` | Orçamento esgotado ou tarefa cancelada; as evidências estão incompletas. |

`buggps_status` mostra a execução válida concluída mais recentemente. Um resultado histórico só continua aplicável quando o código, o caso, os dados fixados e o avaliador ainda correspondem; `not_current_reasons` explica as diferenças. `NO_CODE_CHANGE` mantém o significado de código sem alterações e não confirma uma correção.

As prévias de texto têm limite de 12.000 caracteres e priorizam o resultado, as referências e a próxima ação. Ao ver `output_preview: abbreviated`, leia o rascunho, caso, registro ou patch referenciado. Os resultados estruturados completos e as verificações permanecem inalterados. Não reconstrua testes nem aplique patches a partir de texto abreviado.

## Escopo e limitações

- O resultado cobre o cenário registrado; não comprova a ausência de outros defeitos.
- O estado do frontend precisa ser reinicializável. Uma reprodução de aquecimento precede as tentativas contadas; operações que alteram dados do servidor estão fora do escopo aceito.
- As condições finais são amostradas por 1.000 ms, por padrão, com intervalo alvo de 50 ms. Lacunas e mudanças posteriores não são cobertas.
- O encurtamento retorna um caminho menor confirmado dentro de um orçamento. A gravação completa continua sendo a referência; não há garantia de mínimo global nem de causalidade.
- Os snapshots seguem o Git e excluem dependências e configurações ignoradas. Dependências compartilhadas e entradas de ambiente do controle de referência são registradas separadamente. Um worktree não é um sandbox de segurança.
- Entradas reconhecidas como sensíveis são salvas como referências de ambiente. A detecção é imperfeita; revise os artefatos antes de compartilhar.
- A consistência de definições e registros é verificada. A proteção do shell é limitada; hashes não são uma prova impossível de falsificar.

[Configuração, resultados completos e limitações detalhadas](../../README.md)

## Evidências e feedback

Os testes, a instalação do pacote e os doze casos históricos fixos têm registros separados. Os casos contribuíram para melhorias e formam uma regressão ampliada, não uma avaliação às cegas. As falhas permanecem no denominador.

[Guia dos casos](../../bench/RECORDING-GUIDE.md) · [Registros de execução](../../bench/results) · [Regressões no navegador](../../test/counterexamples.test.js) · [Relatar um problema](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/new)

Inclua versão DSH, sistema operacional, comportamento esperado, veredicto exato e uma reprodução segura. Remova credenciais e dados privados.

Se BugGPS ajudou a verificar uma correção, uma Star ajuda outras pessoas a encontrá-lo.

[Dependências do ambiente e verificação do pacote](../host-compatibility.md)

MIT · [LICENSE](../../LICENSE)


[Reproduzir a verificação da correção do ChartDB](../../bench/repairs/chartdb-dbml-index/README.md) · [DSH rc.5](../../bench/results/account-project-chartdb-dbml-index-2026-11-03.json) · [Caso ChartDB: AGPLv3](../../bench/repairs/chartdb-dbml-index/LICENSE)
