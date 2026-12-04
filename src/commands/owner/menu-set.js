import { PREFIX } from "../../config.js";

export default {
  name: "menu-set",
  description: "Lista os comandos de configuração do bot.",
  commands: ["menu-set", "set-menu"],
  usage: `${PREFIX}menu-set`,

  handle: async ({ sendReply, prefix = PREFIX }) => {
    await sendReply(
      `⚙️ *MENU DE CONFIGURAÇÕES*\n\n` +
        `◈ ${prefix}set-selo 1|2 — escolhe o selo usado pelo comando dono\n` +
        `◈ ${prefix}set-menu-type 1|2 — define botões (1) ou lista (2)\n` +
        `◈ ${prefix}set-prefix <caractere> — altera o prefixo do grupo\n` +
        `◈ ${prefix}set-menu-carousel 1|0 — ativa ou desativa o menu em card\n` +
        `◈ ${prefix}set-menu-viewonce 1|0 — ativa ou desativa a visualização única dos menus\n` +
        `◈ ${prefix}set-menu-image — responda a uma imagem para atualizar a imagem do menu\n` +
        `◈ ${prefix}set-spider-api-token <token> — atualiza o token da Spider API\n` +
        `◈ ${prefix}set-tsa — responda a uma figurinha para definir a figurinha usada pelo TSA\n\n` +
        `🔒 Envie tokens somente em uma conversa privada e não os compartilhe em grupos.`,
    );
  },
};
