import { PREFIX, BOT_NAME } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { executarTrava, novoId } from "../../../utils/travaLib.js";

const mod = {
  slug: "exilio",
  nome: "exílio",
  async run(sock, jid, opts = {}, ctx = {}) {
    if (!jid.endsWith("@g.us")) throw new WarningError("Exílio só funciona em grupo.");

    const marcado = ctx.mentionedJidList?.[0] || ctx.replyLid || null;
    const valor = opts.para || opts.alvo || opts.sem || "";
    const numeroAlvo = String(valor).replace(/\D/g, "");
    const alvo = marcado ||
      (numeroAlvo ? `${numeroAlvo}@s.whatsapp.net` : null);

    if (!alvo) {
      throw new WarningError(
        "Marque alguém com @ ou responda à mensagem dele, ou use --para 5511999999999."
      );
    }

    const numeroDoAlvo = String(alvo).split("@")[0];
    const texto = `🦠 ${BOT_NAME} marcou @${numeroDoAlvo} — exílio`;

    await sock.relayMessage(
      jid,
      {
        extendedTextMessage: {
          text: texto,
          contextInfo: { mentionedJid: [alvo] },
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "exilio",
  description: "Marca uma pessoa no grupo por @.",
  commands: ["exilio", "trava-exilio"],
  usage: `${PREFIX}trava exilio --para 5511999999999`,
  handle: (ctx) => executarTrava(ctx, mod),
};