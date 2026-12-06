import { PREFIX } from "../../config.js";

export default {
  name: "menu-testes",
  description: "Lista comandos usados para testes do bot.",
  commands: ["menu-testes", "testes-menu"],
  usage: `${PREFIX}menu-testes`,

  handle: async ({ sendReply, prefix = PREFIX }) => {
    await sendReply(
      `🧪 *MENU DE TESTES*\n\n` +
        `◈ ${prefix}tb [opção] — testa botões e listas interativas\n` +
        `◈ ${prefix}test-carousel — testa variações de carrossel\n` +
        `◈ ${prefix}test-menu [all] — testa menus com diferentes mídias e cards\n` +
        `◈ ${prefix}test-popup [--max 25] — testa diálogo interativo (envia mensagens repetidas; máximo 999)\n` +
        `◈ ${prefix}testar-selos — testa os selos enviando mensagens citadas\n` +
        `◈ ${prefix}test-music-cover <título> - <artista> — cria uma prévia usando uma imagem respondida\n` +
        `◈ ${prefix}travateste — verifica se o carregador encontra comandos de trava\n` +
        `◈ ${prefix}test-tema all — teste administrativo que altera o tema do grupo por cerca de 2 minutos ou mais\n` +
        `◈ ${prefix}teste-ligacao <ativar|desativar> — configura ligações da WhatsApp Cloud API\n` +
        `◈ ${prefix}testecanvas — teste de canvas disponível para membros\n` +
        `◈ ${prefix}testing — imprime informações da conexão no terminal\n` +
        `◈ ${prefix}teste — imprime a mensagem recebida no terminal; pode incluir o conteúdo dela\n` +
        `\nUse estes comandos somente em chats e grupos de teste. Alguns exigem permissões de admin ou configuração da Cloud API.`,
    );
  },
};
