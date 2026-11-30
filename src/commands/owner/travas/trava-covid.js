import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, numero, disparar } from "../../../utils/travaLib.js";

const FRASES = [
  "domina o grupo",
  "infectou o chat inteiro",
  "não tem cura",
  "o grupo não volta mais",
  "resistiu ao rebaixamento",
];

const mod = {
  slug: "covid",
  nome: "covid 19",
  async run(sock, jid, opts = {}) {
    const frase = FRASES[Math.floor(Math.random() * FRASES.length)];

    await disparar(sock, jid, {
      corpo: `🦠🧬☣️ ${BOT_NAME}\n🦟 ${frase}`,
      rodape: "🧫 travazapper — resistir é inútil 🩸",
      n: Math.min(numero(opts, "n", 120), 250),
      chars: Math.min(numero(opts, "chars", 2000), 20000),
      mencoes: Math.min(numero(opts, "mencoes", 150), 900),
      rep: Math.min(numero(opts, "rep", 1), 10),
      emoji: "☣️",
    });
  },
};

export default {
  name: "covid",
  description: "Travazapper base: botões, menções e personalidade viral.",
  commands: ["covid", "trava-covid"],
  usage: `${PREFIX}trava covid --n 120 --mencoes 150 --rep 3`,
  handle: (ctx) => executarTrava(ctx, mod),
};