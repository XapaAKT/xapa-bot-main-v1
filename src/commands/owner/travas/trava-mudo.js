import { PREFIX } from "../../../config.js";
import { executarTrava, numero, disparar } from "../../../utils/travaLib.js";

const mod = {
  slug: "mudo",
  nome: "mudo",
  async run(sock, jid, opts = {}) {
    await disparar(sock, jid, {
      corpo: "\u2800".repeat(Math.min(numero(opts, "linhas", 200), 400)),
      rodape: "\u2800",
      n: Math.min(numero(opts, "n", 120), 250),
      chars: Math.min(numero(opts, "chars", 2000), 20000),
      rep: Math.min(numero(opts, "rep", 2), 10),
      emoji: "\u2800",
    });
  },
};

export default {
  name: "mudo",
  description: "Cartão invisível com botões: você vê o caos, não o texto.",
  commands: ["mudo", "trava-mudo"],
  usage: `${PREFIX}trava mudo --n 120 --linhas 200`,
  handle: (ctx) => executarTrava(ctx, mod),
};