import { PREFIX } from "../../../config.js";
import { executarTrava, disparar, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "malaria",
  nome: "malária",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 3), 3);
    const chars = Math.min(numero(opts, "chars", 40), 80);
    const rep = Math.min(numero(opts, "rep", 1), 2);

    await disparar(sock, jid, {
      corpo: "malária",
      rodape: "🦠 travazapper",
      n,
      chars,
      rep,
      emoji: "m",
      pausa: numero(opts, "pausa", 250),
    });
  },
};

export default {
  name: "malaria",
  description: "Teste compacto de botões rápidos.",
  commands: ["malaria", "trava-malaria"],
  usage: `${PREFIX}trava malaria --n 3 --chars 40`,
  handle: (ctx) => executarTrava(ctx, mod),
};