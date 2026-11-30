import { randomBytes } from "node:crypto";
import { PREFIX, BOT_NAME } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { executarTrava, novoId, numero, jids, sleep } from "../../../utils/travaLib.js";

const mod = {
  slug: "sussurro",
  nome: "sussurro",
  async run(sock, jid, opts = {}) {
    if (!jid.endsWith("@g.us")) throw new WarningError("Sussurro só funciona em grupo.");

    const n = Math.min(numero(opts, "n", 100), 250);
    const chars = Math.min(numero(opts, "chars", 1500), 20000);
    const mencoes = Math.min(numero(opts, "mencoes", 200), 900);
    const rep = Math.min(numero(opts, "rep", 2), 8);
    const lista = jids(mencoes);
    const bloco = lista.map((j) => "@" + j.split("@")[0]).join(" ");

    for (let r = 0; r < rep; r++) {
      const interno = {
        interactiveMessage: {
          contextInfo: { mentionedJid: lista },
          body: { text: `🤫🦠 sussurro de ${BOT_NAME} ${r}\n\n${bloco}` },
          footer: { text: "🧫 só membro enxerga" },
          nativeFlowMessage: {
            buttons: Array.from({ length: n }, (_, i) => ({
              name: "quick_reply",
              buttonParamsJson: JSON.stringify({
                display_text: "🤫" + "s".repeat(chars),
                id: `s${r}-${i}`,
              }),
            })),
          },
        },
      };

      await sock.relayMessage(
        jid,
        {
          messageContextInfo: { messageSecret: randomBytes(32) },
          groupStatusMessage: { message: interno },
        },
        { messageId: novoId() }
      );

      if (r < rep - 1) await sleep(400);
    }
  },
};

export default {
  name: "sussurro",
  description: "Cartão como status do grupo: só membro enxerga.",
  commands: ["sussurro", "trava-sussurro"],
  usage: `${PREFIX}trava sussurro --n 100 --rep 2`,
  handle: (ctx) => executarTrava(ctx, mod),
};