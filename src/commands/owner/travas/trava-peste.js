import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, numero, disparar } from "../../../utils/travaLib.js";

const mod = {
  slug: "peste",
  nome: "peste negra",
  async run(sock, jid, opts = {}) {
    await disparar(sock, jid, {
      corpo: `🦠 ${BOT_NAME} espalhou a peste`,
      rodape: "🐀 a frota não para",
      n: 3,
      chars: 40,
      mencoes: Math.min(numero(opts, "mencoes", 1), 3),
      rep: Math.min(numero(opts, "rep", 1), 2),
      emoji: "🐀",
      pausa: numero(opts, "pausa", 400),
    });
  },
};

export default {
  name: "peste",
  description: "Teste compacto de cartões em série.",
  commands: ["peste", "trava-peste"],
  usage: `${PREFIX}trava peste --rep 4 --n 80`,
  handle: (ctx) => executarTrava(ctx, mod),
};