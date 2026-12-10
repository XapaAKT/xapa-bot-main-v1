# Guia do ULQUIORRA-BOT: funcionamento e criação de comandos

Este guia descreve o que está implementado neste workspace. Os exemplos de configuração e comandos abaixo não incluem valores de credenciais.

## 1. Visão geral: conexão e despacho

O fluxo principal está em `src/`:

1. **Inicialização — `src/index.js`:** registra tratamento de erros e chama `connect()` para abrir a conexão. Quando recebe o socket, chama `load(socket)`.
2. **Conexão — `src/connection.js`:** cria o socket usando Baileys e carrega o estado de autenticação com `useMultiFileAuthState`. A pasta de sessão é `assets/auth/android/` no Termux e `assets/auth/windows/` nas demais plataformas detectadas pelo código. Se as credenciais ainda não estiverem registradas, solicita um número e mostra um código de pareamento. O arquivo também trata atualizações e tentativas de reconexão.
3. **Eventos — `src/loader.js`:** registra os listeners do socket. Mensagens recebidas (`messages.upsert`) são encaminhadas para o middleware; atualizações de enquetes, chamadas e pedidos para entrar em grupos também têm listeners. Os callbacks são envolvidos por um tratamento de erros.
4. **Processamento — `src/middlewares/onMesssagesUpsert.js`:** processa as mensagens, ignora eventos antigos, aplica verificações como grupo inativo e usuário silenciado, prepara as funções comuns da mensagem, chama o middleware customizável e, por fim, solicita o despacho do comando.
5. **Despacho — `src/utils/dynamicCommand.js`:** procura o comando pelo nome/alias, valida prefixo e contexto, verifica as permissões de acordo com a pasta e chama `command.handle(...)`. Também trata comandos desativados por `disabledReason` e converte erros conhecidos em respostas ao usuário.
6. **Descoberta de comandos — `src/utils/index.js`:** percorre recursivamente os diretórios dentro de `src/commands`, importa arquivos `.js` e `.ts` que não começam com `_` e procura o nome recebido nos aliases do comando.

O listener de mensagens aplica o atraso configurado em `TIMEOUT_IN_MILLISECONDS_BY_EVENT`, atualmente definido em `src/config.js`.

## 2. Estrutura real do projeto

Estrutura resumida das pastas encontradas:

```text
.
├── .skills/
├── assets/
│   ├── audios/
│   ├── auth/
│   ├── auth-backup/
│   ├── auth_old/
│   ├── images/
│   ├── samples/
│   ├── stickers/
│   └── temp/
├── database/
├── docs/
│   └── tutoriais/
├── eggs/
├── logs/
├── src/
│   ├── @types/
│   ├── Comandos antigos/
│   ├── commands/
│   │   ├── admin/
│   │   ├── member/
│   │   │   ├── Economia/
│   │   │   ├── Pokemon/
│   │   │   ├── Utils/
│   │   │   ├── canvas/
│   │   │   ├── downloads/
│   │   │   ├── family/
│   │   │   ├── funny/
│   │   │   ├── game/
│   │   │   ├── ia/
│   │   │   ├── noPrefix/
│   │   │   ├── personalizado/
│   │   │   ├── rpg/
│   │   │   └── search/
│   │   └── owner/
│   │       └── exemplos/
│   │       └── travas/
│   ├── data/
│   ├── database/
│   ├── errors/
│   ├── events/
│   ├── middlewares/
│   ├── services/
│   ├── test/
│   └── utils/
│       ├── family/
│       ├── plugins/
│       └── setmenu/
├── videos/
├── AGENTS.md
├── package.json
└── README.md
```

Também existem arquivos diretamente em `src/`, incluindo `index.js`, `connection.js`, `loader.js`, `config.js`, `messages.js`, `msg.js` e `test.js`.

As pastas principais de comandos são:

- `src/commands/member/`: comandos de membros.
- `src/commands/admin/`: comandos administrativos.
- `src/commands/owner/`: comandos do dono e exemplos.

O tipo retornado pelo carregador de comandos é o nome dessa primeira pasta (`member`, `admin` ou `owner`); o despachante usa esse tipo para verificar permissão. Diretórios internos, como `member/Utils/` ou `owner/exemplos/`, organizam os arquivos, mas não substituem a pasta de permissão.

## 3. Anatomia de um comando real

O comando `ddd`, em `src/commands/member/ddd.js`, segue este formato (o objeto `ddds` com os dados consultados foi omitido):

```javascript
import { PREFIX } from "../../config.js";
import { DangerError } from "../../errors/index.js";

// O arquivo também define o objeto ddds, que relaciona DDDs a regiões.

export default {
  name: "ddd",
  description: "Consulta um DDD brasileiro.",
  commands: ["ddd"],
  usage: `${PREFIX}ddd 31`,

  handle: async ({ args, sendReply }) => {
    const ddd = args[0];

    if (!ddd) {
      throw new DangerError(`Use: ${PREFIX}ddd 31`);
    }

    if (!ddds[ddd]) {
      throw new DangerError("DDD não encontrado.");
    }

    await sendReply(
      `📞 *Consulta de DDD*

🔎 DDD: *${ddd}*

📍 Região:
${ddds[ddd]}`
    );
  },
};
```

Os campos solicitados:

- **`name`**: nome identificador do comando (`"ddd"`).
- **`description`**: descrição usada pelo comando e por recursos que exibem informações dos comandos.
- **`commands`**: lista de nomes que o carregador procura para encontrar este módulo. Aqui, o nome invocável é `"ddd"`.
- **`usage`**: texto de uso. O exemplo monta a instrução com o prefixo importado de `config.js`.
- **`handle`**: função assíncrona chamada quando o comando é executado. Recebe os dados e helpers da mensagem; no exemplo, lê o primeiro argumento, valida a entrada e responde.

O comando é exportado como `default`. O diretório `member` determina seu tipo de permissão; não é necessário implementar dentro dele uma checagem manual de cargo.

## 4. Helpers, `WarningError` e `config.js`

### `sendReply`

Helper injetado no objeto recebido por `handle`. Envia texto ao chat e cita/responde à mensagem que acionou o comando. Aceita texto e, opcionalmente, menções e opções de envio. Exemplo:

```javascript
handle: async ({ sendReply }) => {
  await sendReply("𖤐 Estou aqui. O que houve?");
}
```

Use os helpers injetados em vez de recriar o envio com chamadas diretas ao socket quando um helper existente atende ao caso.

### `sendSuccessReact`

Helper sem argumentos que reage à mensagem do usuário com ✅:

```javascript
handle: async ({ sendSuccessReact }) => {
  await sendSuccessReact();
}
```

Também existe `sendSuccessReply(text)`, que primeiro usa essa reação e depois envia o texto com `sendReply`.

### `WarningError`

Classe exportada por `src/errors/index.js`. Um comando pode lançá-la quando precisa comunicar um aviso. `src/utils/dynamicCommand.js` captura esse tipo e responde por meio de `sendWarningReply`:

```javascript
import { WarningError } from "../../errors/index.js";

if (!args[0]) {
  throw new WarningError("Informe um valor.");
}
```

`sendWarningReply` também aplica a reação de aviso antes de enviar a resposta. Para erros de parâmetro inválido e erros perigosos, o projeto também exporta `InvalidParameterError` e `DangerError`; o despachante trata cada tipo de forma específica.

### `config.js`

`src/config.js` centraliza configurações importadas pelo restante do código. Entre os valores definidos estão:

- prefixo padrão (`PREFIX`), nome e emoji do bot;
- IDs do bot/dono;
- diretórios (`COMMANDS_DIR`, `DATABASE_DIR`, `ASSETS_DIR` e `TEMP_DIR`);
- atraso de eventos (`TIMEOUT_IN_MILLISECONDS_BY_EVENT`);
- modo de desenvolvimento, filtro opcional de grupo e parâmetros de proxy;
- configurações de serviços externos.

O arquivo tenta carregar `.env` no início, ignorando apenas o caso em que esse arquivo não existe. **Não copie o conteúdo integral de `config.js` para outra IA:** o arquivo contém valores de configuração sensíveis. Compartilhe apenas os nomes e trechos sem credenciais, e nunca inclua tokens, chaves, dados de sessão ou conteúdo de `assets/auth/`.

## 5. Regras para criar um comando

1. Crie um arquivo `.js` dentro de `src/commands/` e escolha a pasta de permissão correta: `member`, `admin` ou `owner`. Subpastas são aceitas.
2. Exporte o comando como `default` e defina `name`, `description`, `commands`, `usage` e `handle`, seguindo os comandos existentes.
3. Coloque os nomes invocáveis em `commands`. O carregador procura esses aliases; não basta escolher um nome para o arquivo.
4. Importe configurações e erros usando caminhos relativos corretos a partir da pasta em que o comando está. Para comandos diretamente em `src/commands/member/`, os imports usuais são `../../config.js` e `../../errors/index.js`.
5. Use os helpers recebidos por `handle` (`sendReply`, `sendSuccessReact`, entre outros) e valide os argumentos antes de usá-los.
6. Para mensagens de aviso, lance `WarningError`; use as classes de erro de `src/errors/` adequadas ao caso para aproveitar o tratamento automático do despachante.
7. Não duplique a checagem de permissão de pasta dentro do comando. O despachante usa o diretório `admin`, `member` ou `owner` para decidir o tipo.
8. Se um comando estiver temporariamente indisponível, a propriedade opcional `disabledReason` é reconhecida pelo despachante e bloqueia sua execução enquanto informa o motivo.
9. Se precisar persistir dados, consulte os módulos de banco de dados existentes. Não leia diretamente arquivos JSON de `database/` dentro de comandos se o acesso já for oferecido por `src/utils/database.js`.
10. Não edite manualmente arquivos de autenticação em `assets/auth/` e nunca coloque credenciais no código de um novo comando.

## 6. Exemplo de comando novo

Salve como `src/commands/member/saudacao.js`. Ele usa o formato de exportação e os helpers existentes; por estar em `member`, fica na categoria de comandos para membros.

```javascript
import { PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";

export default {
  name: "saudacao",
  description: "Responde com uma saudação personalizada.",
  commands: ["saudacao"],
  usage: `${PREFIX}saudacao <nome>`,

  handle: async ({ args, sendReply, sendSuccessReact }) => {
    const nome = args[0];

    if (!nome) {
      throw new WarningError(`Use: ${PREFIX}saudacao <nome>`);
    }

    await sendReply(`𖤐 ${nome}, você chamou. O que precisa?`);
    await sendSuccessReact();
  },
};
```

Depois que o arquivo estiver salvo na pasta de comandos, o carregador o inclui na busca recursiva. Não é necessário adicionar um `case` a um despachante central.

## 7. Middlewares: onde colocar lógica global

O middleware customizado oficial fica em `src/middlewares/customMiddleware.js`. Ele recebe:

- `type: "message"` antes de o comando da mensagem ser despachado;
- `type: "participant"` para eventos de entrada/saída, com `action` e `data`;
- `socket` para operações avançadas do Baileys;
- `commonFunctions` em mensagens, contendo os helpers do comando. Em eventos de participante, esse campo é `null`.

Exemplo mínimo de middleware de mensagem:

```javascript
export async function customMiddleware({
  type,
  commonFunctions,
}) {
  if (type !== "message" || !commonFunctions) return;

  const { userMessageText, sendReply } = commonFunctions;
  if (userMessageText?.toLowerCase() === "oi") {
    await sendReply("𖤐 Estou aqui. O que houve?");
  }
}
```

O arquivo atual já tem lógica de exemplo para respostas de áudio a mensagens de riso e a “Oie”. Antes de adicionar outra resposta automática, considere se ela deve rodar em todos os grupos e se precisa ignorar mensagens do próprio bot.

### Fluxo de uma mensagem

`src/loader.js` recebe o evento `messages.upsert` e chama `src/middlewares/onMesssagesUpsert.js`. Esse middleware, em linhas gerais:

1. normaliza a mensagem e obtém remetente, grupo e texto;
2. trata participantes, eventos especiais e filtros do grupo;
3. cria `commonFunctions` por meio de `src/utils/loadCommonFunctions.js`;
4. executa `customMiddleware` para mensagens;
5. chama `src/utils/dynamicCommand.js`, que procura o alias e aplica as permissões.

O middleware de participantes está em `src/middlewares/onGroupParticipantsUpdate.js`. Ele envia as mensagens de boas-vindas e saída somente quando as opções persistidas do grupo estão ativas. Não coloque uma segunda implementação desse fluxo em `customMiddleware`.

Se uma regra deve valer apenas para um comando, implemente-a em `handle()`, não em middleware global. Evite bloquear o loop de mensagens com tarefas longas; use limites, `await` explícito e tratamento de erros que preserve os logs.

## 8. Helpers injetados e tipos

`src/@types/index.d.ts` documenta `CommandHandleProps` e `CustomMiddlewareProps`. Alguns helpers comuns são:

- respostas e reações: `sendReply`, `sendSuccessReply`, `sendErrorReply`, `sendReact`;
- mídia: `sendImageFromBuffer`, `sendImageFromFile`, `sendVideoFromURL`, `sendAudioFromFile`;
- contexto: `args`, `fullArgs`, `fullMessage`, `remoteJid`, `webMessage`, `userLid`;
- sinalizadores da mensagem: `isImage`, `isVideo`, `isAudio`, `isSticker`, `isReply`.

Confira a assinatura no tipo e em `src/utils/loadCommonFunctions.js` antes de usar um helper. Por exemplo, `sendAudioFromFile(path, true)` envia áudio como mensagem de voz; `false` envia como áudio normal. Para recursos que não têm helper adequado, use o socket injetado e cite a mensagem original quando fizer sentido.

## 9. Configuração, segredos e persistência

`src/config.js` centraliza nome/prefixo, diretórios, temporização de eventos, modo de desenvolvimento e configuração de integrações. Os nomes de variáveis podem ser documentados; **valores de tokens, chaves, credenciais e sessão nunca devem ser copiados para documentação, logs, mensagens ou prompts de IA**. Prefira variáveis de ambiente e placeholders em exemplos. Se uma credencial real estiver versionada, remova-a do histórico conforme o procedimento do projeto e substitua-a no serviço correspondente.

Há mais de um módulo de persistência:

- `src/utils/database.js` mantém configurações globais e dados de grupos em `database.json` na raiz;
- `src/database/` contém módulos de dados específicos;
- outros recursos usam arquivos de `database/`, sempre por meio do helper ou módulo correspondente.

Não deduza o local de armazenamento pelo nome do recurso: confira o módulo que o comando já usa e reutilize sua API. Não leia nem grave JSON diretamente em comandos. Valores de configuração precisam de defaults compatíveis com bancos antigos e validação no setter.

Welcome e Exit começam desligados para novos grupos. Em grupos já existentes, valores explicitamente persistidos são preservados; use `welcome 0` e `exit 0` uma vez para desligar um grupo que já estava configurado.

## 10. Menus e ajustes atuais

O menu principal é montado por `src/utils/setmenu/`. `getMenuButtons()` recebe `includeCategoryMenus`; as opções de submenus são incluídas somente no modo de lista. Os formatos e o carrossel são persistidos pelo módulo de banco de dados.

Os menus do dono incluem `menu-set` e `menu-testes`; o menu admin inclui `menu-auto`. O menu principal em modo de lista também oferece esses submenus. Para manter uma lista atualizada:

1. confirme o alias em `commands` no próprio comando;
2. use o prefixo efetivo (`prefix` recebido pelo handler), não assuma que o prefixo global está em uso;
3. atualize os testes de menus quando um item entra ou sai;
4. não anuncie um comando desativado como funcional.

`set-menu-viewonce 1|0` controla a visualização única dos menus que usam esse formato, inclusive os menus de membro/admin/dono e o menu principal quando é enviado em carrossel. O padrão permanece ativo para preservar o comportamento existente.

O comando `tema list [página]` abre uma lista interativa paginada com todos os esquemas conhecidos. As opções são divididas em páginas para respeitar o limite de itens de uma lista do WhatsApp; selecionar uma cor envia o comando correspondente. O ajuste de tema só pode ser aplicado em um grupo.

O teste visual `test-music-cover <título> - <artista>` deve responder a uma imagem de até 16 MB. Ele usa essa imagem fornecida pelo usuário para criar um PNG quadrado de prévia; não busca nem baixa capas de terceiros.

## 11. Serviços, APIs e atribuição de scrapers

Mantenha a extração de páginas e resultados de busca em `src/scrapers/`. Use `src/services/` para integrações de APIs e processamento de mídia; comandos devem apenas coordenar essas funções:

- `src/services/tokito.js` centraliza a integração atual com a API Tokito; `src/services/spider-x-api.js` mantém reexports de compatibilidade;
- `src/scrapers/music-scraper.js` usa `yt-search`, `yt-dlp-wrap` e `yt-dlp` para pesquisa/metadados e extração de mídia do YouTube;
- `src/services/music-lyrics.js` usa `yt-search` e o provedor `lyrics.ovh`;
- `src/commands/member/lyrics-search.js` fornece links de busca para Letras.mus.br, Genius e Musixmatch, sem copiar o texto das letras;
- `src/scrapers/pinterest-scraper.js` consulta resultados de imagens do Pinterest;
- `src/scrapers/google-image-search.js` e `src/scrapers/image-search.js` consultam Google Images e outras fontes de busca;
- `src/services/commons-image-search.js` usa a API do Wikimedia Commons;
- `src/scrapers/pack-media-search.js` consulta Tenor, Giphy, Bing Images e DuckDuckGo Images;
- `src/services/catalog-search.js` usa APIs do Jikan, AniList e TMDb para informações de catálogo;
- `src/services/sticker.js` e `src/services/ffmpeg.js` concentram processamento de mídia.

Os adaptadores de busca identificam a integração do ULQUIORRA-BOT, as bibliotecas utilizadas e as plataformas/provedores de origem. Ao criar ou manter outro scraper, registre essas informações no cabeçalho do arquivo em `src/scrapers/`:

```text
Integração do projeto: mantenedor responsável
Biblioteca/upstream: nome e URL do projeto
Fonte dos dados: site ou API
Licença/termos e limites conhecidos
```

Não atribua ao projeto o conteúdo ou o código de terceiros. Dê crédito ao autor da biblioteca, ao serviço que fornece os dados e ao mantenedor da integração separadamente; confira os nomes e licenças nas fontes oficiais antes de afirmar autoria. Créditos não substituem autorização para copiar ou redistribuir conteúdo. Scrapers e downloads devem respeitar direitos autorais, termos de uso, limites de acesso e a autorização do usuário para o material solicitado.

O comando `letra <música e artista>` retorna links de busca para os provedores de letras; ele não copia nem envia o texto completo. Prefira esse formato quando a fonte não autorizar a redistribuição do conteúdo.

## 12. Conexão Baileys e diagnóstico

`src/connection.js` configura o socket, estado de autenticação, pareamento e reconexão. `src/loader.js` registra listeners; `src/utils/badMacHandler.js` trata uma classe específica de falhas de sessão. Ao investigar uma desconexão:

1. registre o status e o erro, sem imprimir credenciais nem arquivos de autenticação;
2. diferencie `loggedOut`, `badSession`, `restartRequired` e falhas transitórias;
3. confirme se uma tentativa de reconexão anterior ainda está ativa antes de iniciar outra;
4. teste o listener isoladamente antes de alterar o fluxo global.

O hook de reconhecimento para stanzas `<status>` do Baileys é aplicado pelo script de instalação `scripts/patch-baileys-chat-theme.js`. Ele usa o `sendMessageAck` existente e encaminha falhas para `onUnexpectedError`, seguindo a correção proposta em [WhiskeySockets/Baileys#2866](https://github.com/WhiskeySockets/Baileys/pull/2866). Não edite `node_modules` manualmente: alterações ali são descartadas ao reinstalar dependências; mantenha o patch idempotente no script do projeto.

Os logs do bot ficam em `assets/temp/wa-logs.txt`. Redija IDs e dados pessoais ao compartilhar logs externamente.

## 13. Testes e validação

O projeto usa o runner nativo do Node. Execute somente o teste relacionado à alteração durante o desenvolvimento:

```powershell
node --test src/test/tema.test.js
node --test src/test/command-menus.test.js
node --test src/test/music-cover-card.test.js
node --check src/commands/member/exemplo.js
```

Crie testes focados para comportamento novo: permissões, limites de entrada, fallbacks ou formatos de saída. Evite testes que dependam de WhatsApp, credenciais reais, acesso irrestrito à rede ou alterações persistentes na sessão. Para integrações externas, injete funções de envio/download e teste os resultados com dados controlados.

## 14. Checklist para pessoas e agentes de IA

Antes de alterar o bot:

- leia este guia e `AGENTS.md`; use `README.md` para instalação e tutoriais de usuário;
- leia o comando, helper e serviço existentes antes de adicionar uma implementação;
- mantenha a mudança dentro da camada apropriada: comando, middleware, serviço ou persistência;
- preserve as alterações já existentes no worktree e não altere `assets/auth/`;
- valide aliases, pasta de permissão, prefixos por grupo, limites de mídia e tratamento de erros;
- adicione ou ajuste um teste focado e atualize esta documentação quando o fluxo mudar;
- nunca envie segredos, dados de sessão ou mensagens privadas para ferramentas externas ou prompts de IA.

Para pedir ajuda a uma IA, compartilhe apenas os arquivos necessários, remova tokens e dados pessoais e peça que ela indique quais arquivos pretende mudar antes de uma refatoração ampla. A IA deve citar as fontes verificadas, não inventar APIs e não afirmar que uma integração externa foi testada sem execução real.
