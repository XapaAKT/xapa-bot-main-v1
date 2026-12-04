import { PREFIX } from "../../../config.js";
import { executarTrava, numero, disparar } from "../../../utils/travaLib.js";

const mod = {
  slug: "mudo",
  nome: "mudo",
  async run(sock, jid, opts = {}) {
    await disparar(sock, jid, {
      corpo: "Teste de cartão compacto",
      rodape: "renderização",
      n: 3,
      chars: 40,
      rep: 1,
      emoji: "T",
    });
  },
};

export default {
  name: "mudo",
  description: "Teste compacto de renderização de cartão.",
  commands: ["mudo", "trava-mudo"],
  usage: `${PREFIX}trava mudo --n 120 --linhas 200`,
  handle: (ctx) => executarTrava(ctx, mod),
};