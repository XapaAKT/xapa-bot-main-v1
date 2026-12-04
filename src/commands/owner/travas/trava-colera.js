import { randomBytes } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "colera",
  nome: "cólera",
  async run(sock, jid, opts = {}) {
    const { proto } = await import("baileys");
    const n = Math.min(numero(opts, "n", 3), 5);
    const chars = Math.min(numero(opts, "chars", 12), 40);
    const campo = proto?.Message?.PollCreationMessageV3
      ? "pollCreationMessageV3"
      : "pollCreationMessage";

    await sock.relayMessage(
      jid,
      {
        messageContextInfo: { messageSecret: randomBytes(32) },
        [campo]: {
          name: "🦠 cólera",
          options: Array.from({ length: n }, (_, i) => ({
            optionName: `🦠 op${i} ${"x".repeat(chars)}`,
          })),
          selectableOptionsCount: 1,
        },
      },
      {
        messageId: novoId(),
        additionalNodes: [{ tag: "meta", attrs: { polltype: "creation" }, content: undefined }],
      }
    );
  },
};

export default {
  name: "colera",
  description: "Teste seguro de enquete com poucas opções.",
  commands: ["colera", "trava-colera"],
  usage: `${PREFIX}trava colera --n 3`,
  handle: (ctx) => executarTrava(ctx, mod),
};