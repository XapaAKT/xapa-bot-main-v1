import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "carrossel",
  nome: "carrossel",
  async run(sock, jid, opts = {}) {
    const cards = Math.min(numero(opts, "cards", 2), 3);
    const chars = Math.min(numero(opts, "chars", 40), 80);
    const porCard = Math.min(numero(opts, "botoes", 2), 3);

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: { text: "🦠 carrossel" },
          carouselMessage: {
            cards: Array.from({ length: cards }, (_, c) => ({
              body: { text: `Teste do card ${c + 1}` },
              nativeFlowMessage: {
                buttons: Array.from({ length: porCard }, (_, b) => ({
                  name: "quick_reply",
                  buttonParamsJson: JSON.stringify({
                    display_text: `opção ${b + 1} ` + "k".repeat(chars),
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
  description: "Teste seguro de carrossel compacto.",
  commands: ["carrossel", "trava-carrossel"],
  usage: `${PREFIX}trava carrossel --cards 10 --chars 15000`,
  handle: (ctx) => executarTrava(ctx, mod),
};