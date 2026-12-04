import { PREFIX } from "../../config.js";

export default {
  name: "menu-auto",
  description: "Lista os comandos de automação disponíveis para administradores.",
  commands: ["menu-auto", "menu-automaticos", "automaticos-menu"],
  usage: `${PREFIX}menu-auto`,

  handle: async ({ sendReply, prefix = PREFIX }) => {
    await sendReply(
      `🤖 *MENU DE COMANDOS AUTOMÁTICOS*\n\n` +
        `◈ ${prefix}welcome 1|0 — ativa ou desativa as boas-vindas\n` +
        `◈ ${prefix}audio-evento 1|0 — ativa ou desativa o áudio ao responder o dono\n` +
        `◈ ${prefix}auto-responder 1|0 — ativa ou desativa o auto-responder\n` +
        `◈ ${prefix}list-auto-responder — lista os termos configurados\n` +
        `◈ ${prefix}auto-sticker 1|0 — ativa ou desativa figurinhas automáticas\n` +
        `◈ ${prefix}as on|off|1|0 — ativa ou desativa figurinha automática com áudio`,
    );
  },
};
