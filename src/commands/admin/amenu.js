import { PREFIX } from "../../config.js";
import { readMore } from "../../utils/index.js";
import { getMenuSettings } from "../../utils/database.js";

export default {
  name: "amenu",
  description: "Menu de comandos para administradores",
  commands: ["amenu", "menu-admin"],
  usage: `${PREFIX}amenu`,
  
  handle: async ({ socket, remoteJid }) => {
    await socket.sendMessage(remoteJid, {
      text: `╔═══════ೋღ🩸ღೋ═══════╗
      𖤐 ULQUIORRA-BOT
          『 MENU • ADMINISTRAÇÃO 』
╚═══════ೋღ🩸ღೋ═══════╝

${readMore()}

╭━──────༺🩸༻──────━╮
┃ ☠️ 𝐀𝐜𝐞𝐬𝐬𝐨 𝐀𝐝𝐦𝐢𝐧𝐢𝐬𝐭𝐫𝐚𝐭𝐢𝐯𝐨
┃ ⛓️ 𝐀 𝐨𝐫𝐝𝐞𝐦 𝐝𝐨 𝐠𝐫𝐮𝐩𝐨
┃     𝐝𝐞𝐩𝐞𝐧𝐝𝐞 𝐝𝐞 𝐯𝐨𝐜𝐞̂.
╰━──────༺🩸༻──────━╯

◦•●◉✠ 𝔄𝔇𝔐ℑ𝔑 ✠◉●•◦

╔═ೋ༺⛓️༻ೋ═╗
┃ 🛡️ 𝐀𝐍𝐓𝐈𝐒
╚═ೋ༺⛓️༻ೋ═╝

◈ def
◈ anti-audio
◈ anti-document
◈ anti-event
◈ anti-image
◈ anti-link
◈ anti-lottier-sticker
◈ anti-payment
◈ anti-product
◈ anti-status-grupo
◈ anti-sticker
◈ anti-video

✦━━━━━━━━━━━━━━━━━━━━✦

╔═ೋ༺🩸༻ೋ═╗
┃ ⚔️ 𝐌𝐎𝐃𝐄𝐑𝐀𝐂̧𝐀̃𝐎
╚═ೋ༺🩸༻ೋ═╝

◈ ban
◈ delete
◈ mute
◈ unmute
◈ warn
◈ unwarn
◈ warn-reactivate
◈ bafk
◈ lafk
◈ registrou

✦━━━━━━━━━━━━━━━━━━━━✦

╔═ೋ༺☠️༻ೋ═╗
┃ 👑 𝐆𝐄𝐑𝐄𝐍𝐂𝐈𝐀𝐌𝐄𝐍𝐓𝐎
╚═ೋ༺☠️༻ೋ═╝

◈ promover
◈ rebaixar
◈ exit
◈ block-wpp

✦━━━━━━━━━━━━━━━━━━━━✦

╔═ೋ༺🩸༻ೋ═╗
┃ 💬 𝐂𝐇𝐀𝐓
╚═ೋ༺🩸༻ೋ═╝

◈ limpar-chat
◈ agendar-mensagem
◈ abrir
◈ fechar
◈ hide-tag
◈ link-grupo
◈ only-admin
◈ set-name
◈ test-tema all (10 esquemas, pausa de 10 s; foto por resposta)
◈ welcome
◈ audio-evento
◈ auto-responder
◈ list-auto-responder
◈ auto-sticker
◈ as (auto-FA) on|off|1|0
◈ menu-auto (lista completa de automações)

✦━━━━━━━━━━━━━━━━━━━━✦

╔═ೋ༺⛓️༻ೋ═╗
┃ 🔥 𝐒𝐈𝐒𝐓𝐄𝐌𝐀𝐒
╚═ೋ༺⛓️༻ೋ═╝

◈ on (reativa o bot desativado)
◈ off
◈ def
◈ set-proxy (DESATIVADO)

✦━━━━━━━━━━━━━━━━━━━━✦

╭────ೋ༺☠️༻ೋ────╮
┃ 🩸 "𝐐𝐮𝐞𝐦 𝐧𝐚̃𝐨
┃ 𝐜𝐨𝐧𝐭𝐫𝐨𝐥𝐚 𝐨
┃ 𝐜𝐚𝐨𝐬...
┃ 𝐚𝐜𝐚𝐛𝐚
┃ 𝐜𝐨𝐧𝐬𝐮𝐦𝐢𝐝𝐨
┃ 𝐩𝐨𝐫 𝐞𝐥𝐞."
╰────ೋ༺☠️༻ೋ────╯`,
      viewOnce: getMenuSettings().viewOnce
    });
  },
};