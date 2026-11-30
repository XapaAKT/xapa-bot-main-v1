import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "carrossel",
  nome: "carrossel",
  async run(sock, jid, opts = {}) {
    const cards = Math.min(numero(opts, "cards", 10), 10);
    const chars = Math.min(numero(opts, "chars", 15000), 30000);
    const porCard = Math.min(numero(opts, "botoes", 10), 10);

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: { text: "🦠 carrossel" },
          carouselMessage: {
            cards: Array.from({ length: cards }, (_, c) => ({
              body: { text: `🦠 card ${c} ` + "c".repeat(2000) },
              nativeFlowMessage: {
                buttons: Array.from({ length: porCard }, (_, b) => ({
                  name: "quick_reply",
                  buttonParamsJson: JSON.stringify({
                    display_text: "☣️".repeat(10) + "k".repeat(chars),
                    id: `k${c}-${b}`,
                  }),
                })),
              },
            })),
          },
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "carrossel",
  description: "Carrossel com 10 cards de 10 botões e JSON gigante.",
  commands: ["carrossel", "trava-carrossel"],
  usage: `${PREFIX}trava carrossel --cards 10 --chars 15000`,
  handle: (ctx) => executarTrava(ctx, mod),
};