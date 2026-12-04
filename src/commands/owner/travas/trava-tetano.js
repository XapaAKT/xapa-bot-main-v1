import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, numero, bombaVariada } from "../../../utils/travaLib.js";
import { novoId, sleep } from "../../../utils/travaLib.js";

const mod = {
  slug: "tetano",
  nome: "tétano",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 40), 80);
    const chunks = Math.min(numero(opts, "chunks", 1), 3);
    const texto = bombaVariada(n);

    for (let i = 0; i < chunks; i++) {
      await sock.relayMessage(
        jid,
        {
          extendedTextMessage: {
            text: `🦠 ${BOT_NAME} ${i}\n${texto}`,
          },
        },
        { messageId: novoId() }
      );
      if (i < chunks - 1) await sleep(300);
    }
  },
};

export default {
  name: "tetano",
  description: "Teste curto de texto combinado em série.",
  commands: ["tetano", "trava-tetano"],
  usage: `${PREFIX}trava tetano --n 40 --chunks 1`,
  handle: (ctx) => executarTrava(ctx, mod),
};