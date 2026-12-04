import { PREFIX, BOT_NAME } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { executarTrava, numero, disparar, jids } from "../../../utils/travaLib.js";

const mod = {
  slug: "sarampo",
  nome: "sarampo",
  async run(sock, jid, opts = {}) {
    if (!jid.endsWith("@g.us")) throw new WarningError("Sarampo só funciona em grupo.");

    let reais = 0;
    try {
      const meta = await sock.groupMetadata(jid);
      reais = meta.participants.length;
    } catch {
      throw new WarningError("Não consegui ler os participantes.");
    }

    const fake = Math.min(numero(opts, "fake", 1), 3);

    await disparar(sock, jid, {
      corpo: `🦠🩸 ${BOT_NAME} marcou ${reais} membros e ${fake} fantasmas`,
      rodape: "📛 todo mundo citado",
      n: 3,
      chars: 40,
      mencoes: Math.min(reais + fake, 3),
      rep: Math.min(numero(opts, "rep", 1), 2),
      emoji: "📛",
    });
  },
};

export default {
  name: "sarampo",
  description: "Teste compacto de menções em cartão.",
  commands: ["sarampo", "trava-sarampo"],
  usage: `${PREFIX}trava sarampo --fake 400 --rep 2`,
  handle: (ctx) => executarTrava(ctx, mod),
};