import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "zika",
  nome: "zika",
  async run(sock, jid, opts = {}) {
    const secoes = Math.min(numero(opts, "secoes", 60), 100);
    const linhas = Math.min(numero(opts, "linhas", 20), 30);

    await sock.relayMessage(
      jid,
      {
        listMessage: {
          title: "zika",
          description: "lista",
          buttonText: "abrir",
          listType: 1,
          sections: Array.from({ length: secoes }, (_, s) => ({
            title: "seção " + s,
            rows: Array.from({ length: linhas }, (_, r) => ({
              title: "linha " + r,
              description: "desc " + r,
              rowId: `z${s}-${r}`,
            })),
          })),
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "zika",
  description: "Lista com milhares de linhas.",
  commands: ["zika", "trava-zika"],
  usage: `${PREFIX}trava zika --secoes 60 --linhas 20`,
  handle: (ctx) => executarTrava(ctx, mod),
};