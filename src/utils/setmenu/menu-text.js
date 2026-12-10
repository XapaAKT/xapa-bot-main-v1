import { BOT_IDENTITY } from "../personality.js";

export function getMenuText(userName) {
  return {
    text: `𖤐 ULQUIORRA-BOT · MENU PRINCIPAL

Escolha uma categoria. Os comandos fazem o resto.`,
    footer: `${BOT_IDENTITY}
⛓ ${userName} · escolha seu próximo passo`,
  };
}
