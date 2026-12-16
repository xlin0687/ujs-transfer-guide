# Guia de Transferência de Curso da Universidade de Jiangsu

[Português (Brasil)](README.pt-BR.md) | [简体中文](README.md)

Ferramenta para consultar o fluxo de transferência de curso, as disciplinas dos cursos e comparar diferenças de créditos da Universidade de Jiangsu.

O projeto é composto por um front-end nativo de navegador e um serviço Node.js; em tempo de execução, não requer a instalação de dependências npm adicionais. Quando nenhum modelo externo está configurado, o assistente de transferência de curso recorre ao modo de perguntas e respostas baseado nos materiais; a consulta de disciplinas, a comparação de planos de estudos e os registros pessoais continuam disponíveis.

> **Atenção:** este repositório é um repositório de código-fonte e dados do site, não é um pacote de entrega offline. A imagem Docker offline (`image/`), os registros de verificação (`verification/`), os pacotes de entrega em `outputs/` e artefatos gerados como `web/dist/` e `web/test-results/` não são incluídos no Git. Se precisar da imagem offline ou dos materiais de verificação, use o pacote de entrega do projeto.

## Funcionalidades

- Fluxo de transferência de curso: orientação em cinco etapas e 22 passos, com progresso salvo localmente no navegador.
- Planos de estudos e disciplinas: consulte planos de estudos, disciplinas, composição de créditos, disciplinas de exame e PDFs dos planos por faculdade e curso.
- Comparação de cursos e disciplinas: compare disciplinas e diferenças de créditos entre o curso atual e o curso-alvo; é possível registrar disciplinas já aprovadas, adicionar favoritos e salvar comparações.
- Materiais e referências: referências de rebaixamento de série de anos anteriores, materiais de preparação para a prova escrita de computação e links para páginas oficiais de publicação e anexos.
- Assistente de transferência de curso (opcional): depois de configurar um serviço de modelo compatível com `POST /chat/completions`, responde a perguntas com base na página atual e nos itens favoritados; sem configuração, usa o modo de perguntas e respostas baseado nos materiais e não inventa respostas do modelo.
- Registros locais no navegador: meu curso, curso-alvo, favoritos e registros de comparação ficam salvos apenas no navegador atual, com suporte a backup, importação e exportação.

Para ver todas as funcionalidades, definições dos dados e comportamento da IA, consulte [`web/README.md`](web/README.md).

## Como começar

Requisitos: Node.js 22 ou superior (recomendado: 24). Em tempo de execução, não há dependências npm adicionais; não é necessário executar `npm install`. Todos os comandos abaixo devem ser executados na raiz do repositório.

### Execução local

```powershell
npm --prefix web run dev
```

Acesse <http://127.0.0.1:5173/>.

### Build e execução com Docker Compose

```powershell
docker compose up --build -d --wait
```

Acesse o mesmo endereço. O primeiro build precisa baixar a imagem base do Node. O repositório não contém uma imagem offline; as etapas de importação offline em [`docs/docker-delivery.md`](docs/docker-delivery.md) que exigem `image/` se aplicam apenas ao pacote de entrega completo.

## Configuração de IA (opcional)

O serviço Node local lê `web/.env` (copie de `web/.env.example`); o Docker Compose lê `.env` na raiz (copie de `.env.example`). As duas configurações podem ser deixadas em branco; sem um modelo configurado, o assistente volta automaticamente ao modo de perguntas e respostas baseado nos materiais.

```dotenv
MODEL_BASE_URL=https://your-provider.example/v1
MODEL_NAME=your-model-name
MODEL_API_KEY=
# Opcional: timeout de uma chamada ao modelo, padrão 30000 ms, máximo 120000
# MODEL_TIMEOUT_MS=30000
```

A API deve ser compatível com `POST /chat/completions`; a chave é lida apenas pelo servidor e não é gravada nos artefatos do navegador. A variável de porta do serviço local é `PORT` e a do Docker Compose é `APP_PORT` (o padrão de ambas é 5173).

## Verificações

```powershell
npm --prefix web test
npm --prefix web run build
npm --prefix web run package:check
```

O `package:check` faz apenas verificações de leitura: não compila, não compacta e não chama modelos. A verificação completa no navegador requer Playwright e Chromium; consulte [`web/README.md`](web/README.md) para os scripts e instruções de verificação de IA.

## Estrutura do repositório

```text
web/             páginas do front-end, serviço Node, build e scripts de teste
pyfa_json/       dados convertidos dos planos de estudos
data/            registros de auditoria e verificação de dados
docs/            documentação de execução, entrega e dados
scripts/         scripts auxiliares de verificação
style-previews/  imagens comparativas de estilos de interface
转专业相关文件/  dados de análise e materiais organizados
```

`web/public/` contém os PDFs dos planos de estudos e os materiais de preparação incluídos com o código-fonte; `web/dist/` e `web/test-results/` não são versionados e são gerados localmente pelos comandos de build ou de verificação.

## Dados e limites

Os dados dos planos de estudos usam diretamente os resultados convertidos de `pyfa_json/` no repositório, mantendo as dúvidas de conversão já conhecidas, sem reconverter nem revisar os PDFs. As diferenças de créditos e as correspondências entre disciplinas são estimativas do sistema; a decisão oficial depende da análise da universidade.

Com um modelo externo configurado, o assistente não envia ao modelo números de matrícula, nomes, notas, disciplinas já aprovadas ou dados de documentos. Os registros pessoais ficam salvos apenas no navegador atual; para usá-los em outro dispositivo, exporte e importe manualmente.

## Mais informações

- [Documentação do aplicativo web: funcionalidades, configuração de IA e scripts de verificação](web/README.md)
- [Guia de execução com Docker](docs/docker-delivery.md)
- [Escopo de entrega e critérios de aceitação](docs/packaging-preparation.md)
