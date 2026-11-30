import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, numero, disparar } from "../../../utils/travaLib.js";

const mod = {
  slug: "peste",
  nome: "peste negra",
  async run(sock, jid, opts = {}) {
    await disparar(sock, jid, {
      corpo: `🦠 ${BOT_NAME} espalhou a peste`,
      rodape: "🐀 a frota não para",
      n: Math.min(numero(opts, "n", 80), 250),
      chars: Math.min(numero(opts, "chars", 4000), 20000),
      mencoes: Math.min(numero(opts, "mencoes", 250), 900),
      rep: Math.min(numero(opts, "rep", 4), 20),
      emoji: "🐀",
      pausa: numero(opts, "pausa", 400),
    });
  },
};

export default {
  name: "peste",
  description: "Cartões em série com menções: o grupo afunda.",
  commands: ["peste", "trava-peste"],
  usage: `${PREFIX}trava peste --rep 4 --n 80`,
  handle: (ctx) => executarTrava(ctx, mod),
};