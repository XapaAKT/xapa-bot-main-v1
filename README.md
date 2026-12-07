# ꧁༺𖤐 ULQUIORRA-BOT 𖤐༻꧂

<p align="center">
  <img src="https://img.shields.io/badge/STATUS-EM_DESENVOLVIMENTO-8B0000?style=for-the-badge&logo=github&logoColor=white" />
  <img src="https://img.shields.io/badge/NODE.JS-000000?style=for-the-badge&logo=nodedotjs&logoColor=339933" />
  <img src="https://img.shields.io/badge/BAILEYS-000000?style=for-the-badge&logo=whatsapp&logoColor=25D366" />
</p>

<p align="center">
  <strong>☠︎ NEM TUDO QUE FUNCIONA ESTÁ VIVO. ☠︎</strong>
  <br/>
  <em>Nem tudo que quebra é um fracasso.</em>
</p>

<p align="center">
  ⛧ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ⛧
</p>

### 𖤐 01 — O PROJETO

**ULQUIORRA-BOT** é um projeto de automação para WhatsApp desenvolvido com Node.js e Baileys.

Criado por meio de experimentação, curiosidade e do desejo constante de entender o que acontece nos bastidores.

Mais do que uma coleção de comandos, este projeto é um espaço para desenvolvimento, testes, criatividade e exploração técnica.

O objetivo não é criar algo perfeito.

É entender como as coisas funcionam, descobrir o que pode ser melhorado e transformar ideias em algo funcional.

### ⛓ 02 — A FILOSOFIA

> "Nem tudo que funciona está vivo. Nem tudo que quebra é um fracasso."

Código é estrutura. Erros são descobertas. O caos faz parte do processo.

Cada experimento deixa algo para trás. Cada falha revela algo que antes não era percebido.

**Construa. Experimente. Quebre. Entenda. Reconstrua.**

### ☣︎ 03 — TECNOLOGIAS

| Tecnologia | Finalidade |
|:---|:---|
| Node.js | Ambiente de execução |
| Baileys | Conexão e comunicação com o WhatsApp |
| JavaScript | Lógica da aplicação |

### ⚙︎ 04 — COMO COMEÇAR

Clone o repositório:

```bash
git clone https://github.com/XapaAKT/xapa-bot-main-v1.git
```

Entre na pasta do projeto:

```bash
cd xapa-bot-main-v1
```

Instale as dependências:

```bash
npm install
```

Configure o ambiente e as opções necessárias e, em seguida, inicie o bot usando o script apropriado do projeto.

The `removebg` command requires a `REMOVE_BG_API_KEY` environment variable from
[remove.bg](https://www.remove.bg/api). The owner-only `gerar-link` command
requires the Linker API credentials configured in `src/config.js`.

#### Painel em uma rede privada

O painel inicia junto com o bot e, por padrão, usa a porta `3001`. Para acessá-lo
de forma mais reservada, mantenha o notebook e o celular em uma rede Wi-Fi
privada e protegida por senha. Evite redes públicas ou de convidados.

1. Opcionalmente, no arquivo `.env` da pasta do bot, defina
   `DASHBOARD_PASSWORD` com uma senha aleatória e exclusiva de pelo menos 16
   caracteres. Não compartilhe essa senha. Se deixar a variável sem definir,
   na primeira inicialização o bot gera uma senha. O endereço e a senha
   aparecem juntos no terminal quando o painel inicia e após cada reconexão
   do WhatsApp. A senha gerada fica salva localmente em
   `assets/temp/dashboard-password`.

2. Inicie o bot como de costume. O terminal mostrará o endereço do painel.
   No próprio notebook, você também pode abrir `http://127.0.0.1:3001`.

3. Para acessar pelo celular, conecte-o à mesma rede Wi-Fi do notebook. No
   Windows, execute `ipconfig` no terminal e localize o endereço IPv4 do
   notebook. No navegador do celular, abra `http://IP_DO_NOTEBOOK:3001`,
   substituindo `IP_DO_NOTEBOOK` pelo endereço encontrado, e entre com a senha.

4. Se o Firewall do Windows perguntar, permita o acesso somente em redes
   privadas. Não crie redirecionamento de porta no roteador nem exponha o
   painel diretamente à internet. O painel aceita conexões de redes privadas
   e exige a senha configurada.

O painel **ULQUIORRA-BOT** oferece navegação para grupos, proteção, moderação,
boas-vindas, comandos, respostas automáticas, advertências, permissões, logs e
configurações. Grupos, prefixos, antilink, boas-vindas e o estado do
auto-responder usam configurações já existentes. Os comandos disponíveis para
dono, administrador e membro podem ser executados com argumentos e participante
selecionado. Comandos de alto risco, como execução de comandos do sistema e
ações em massa, permanecem indisponíveis no painel. O botão **Sair de grupos**
permite selecionar vários grupos; essa ação remove o bot, mas não apaga os
grupos nem o histórico.

Antispam, antiflood, despedidas e outros recursos sem integração são marcados
como pendentes, sem controles que aparentem salvar configurações. A contagem de
mensagens e o histórico global de eventos ainda não são coletados; o painel
exibe apenas métricas disponíveis e ações da sessão atual.

Para trocar a senha gerada automaticamente, pare o bot, apague
`assets/temp/dashboard-password` e inicie-o novamente. Se você configurou
`DASHBOARD_PASSWORD` no `.env`, altere o valor nesse arquivo e reinicie o bot.
Para mudar a porta padrão, defina `DASHBOARD_PORT` no `.env`.

### 🩸 05 — CONTRIBUTING

Improvements, ideas, and experiments are welcome.

If you want to participate in the project's evolution, read the [CONTRIBUTING.md](CONTRIBUTING.md) guidelines before submitting changes.

### 𖣘 06 — DISCLAIMER

Este projeto é destinado a fins educacionais, experimentais e de desenvolvimento pessoal.

Use-o com responsabilidade. Respeite os termos do WhatsApp, a privacidade de
outras pessoas e as leis aplicáveis.

---

<p align="center">
  ⛧━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━⛧
  <br/><br/>
  <strong>𖤐 ULQUIORRA-BOT</strong>
  <br/>
  <em>Construído no caos. Aperfeiçoado com código.</em>
  <br/><br/>
  ⛓ 𝕏𝕬𝕻𝕬 𝕴𝕹 𝕮𝕳𝕬𝕴𝕹𝕾 ⛓
</p>
