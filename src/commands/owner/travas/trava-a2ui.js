import { PREFIX } from "../../../config.js";
import { DangerError } from "../../../errors/index.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "a2ui",
  nome: "a2ui",
  async run(sock, jid, opts = {}) {
    const blocos = Math.min(numero(opts, "blocos", 400), 800);
    const b = await import("baileys");
    const IM = b.proto?.Message?.InteractiveMessage;

    const superficie = {
      surfaceId: "trava",
      catalogId: b.A2UI_BASIC_CATALOG ?? "basic",
      components: Array.from({ length: blocos }, (_, i) => ({
        id: `c${i}`,
        type: "Text",
        text: `🦠 linha ${i} ` + "t".repeat(120),
      })),
    };

    const tentativas = [];

    if (typeof b.sendA2UI === "function") {
      tentativas.push(["sendA2UI", async () => {
        const conteudo = await b.sendA2UI({ surface: superficie, body: "a2ui" });
        await sock.relayMessage(jid, conteudo?.message ?? conteudo, { messageId: novoId() });
      }]);
    }

    if (IM?.BloksWidget) {
      tentativas.push(["bloksWidget", async () => {
        await sock.relayMessage(
          jid,
          { interactiveMessage: { body: { text: "🦠 a2ui" }, bloksWidget: { payload: JSON.stringify(superficie) } } },
          { messageId: novoId() }
        );
      }]);
    }

    tentativas.push(["botoes", async () => {
      await sock.relayMessage(
        jid,
        {
          interactiveMessage: {
            body: { text: "🦠 a2ui (fallback)" },
            nativeFlowMessage: {
              buttons: Array.from({ length: 100 }, (_, i) => ({
                name: "quick_reply",
                buttonParamsJson: JSON.stringify({ display_text: "🦠" + "a".repeat(3000), id: "a" + i }),
              })),
            },
          },
        },
        { messageId: novoId() }
      );
    }]);

    const erros = [];
    for (const [nome, fn] of tentativas) {
      try {
        await fn();
        console.log(`[trava:a2ui] estratégia usada: ${nome}`);
        return;
      } catch (e) {
        erros.push(`${nome}: ${e?.message}`);
      }
    }

    throw new DangerError(`todas falharam — ${erros.join(" | ")}`);
  },
};

export default {
  name: "a2ui",
  description: "Superfície A2UI densa, com fallback para botões.",
  commands: ["a2ui", "trava-a2ui"],
  usage: `${PREFIX}trava a2ui --blocos 400`,
  handle: (ctx) => executarTrava(ctx, mod),
};