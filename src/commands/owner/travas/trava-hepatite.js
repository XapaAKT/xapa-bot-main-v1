import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero, THUMB } from "../../../utils/travaLib.js";

const mod = {
  slug: "hepatite",
  nome: "hepatite",
  async run(sock, jid, opts = {}) {
    const tamanho = Math.min(numero(opts, "tamanho", 1024), 4096);
    const paginas = Math.min(numero(opts, "paginas", 1), 10);
    const nome = "teste-" + ("h".repeat(Math.min(numero(opts, "nome", 8), 32)));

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
  description: "Teste seguro de metadados de documento PDF.",
  commands: ["hepatite", "trava-hepatite"],
  usage: `${PREFIX}trava hepatite --tamanho 1024 --paginas 1`,
  handle: (ctx) => executarTrava(ctx, mod),
};