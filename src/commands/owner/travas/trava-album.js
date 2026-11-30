import { randomBytes } from "node:crypto";
import { PREFIX } from "../../../config.js";
import { executarTrava, novoId, numero, sleep, thumbPodre, THUMB, TIPO_ALBUM } from "../../../utils/travaLib.js";

const mod = {
  slug: "album",
  nome: "álbum",
  async run(sock, jid, opts = {}) {
    const { proto, prepareWAMessageMedia } = await import("baileys");
    const n = Math.min(numero(opts, "n", 500), 2000);
    const lado = numero(opts, "lado", 16384);
    const filhos = Math.min(numero(opts, "filhos", 8), 30);
    const tipo = proto.MessageAssociation?.AssociationType?.MEDIA_ALBUM ?? TIPO_ALBUM;

    const up = await prepareWAMessageMedia({ image: THUMB }, { upload: sock.waUploadToServer });

    const parentId = novoId();
    const parentKey = { remoteJid: jid, id: parentId, fromMe: true };

    await sock.relayMessage(
      jid,
      {
        messageContextInfo: { messageSecret: randomBytes(32) },
        albumMessage: { expectedImageCount: n, expectedVideoCount: 0 },
      },
      { messageId: parentId }
    );

    await sleep(500);

    for (let i = 0; i < filhos; i++) {
      const filho = proto.Message.fromObject({
        messageContextInfo: {
          messageSecret: randomBytes(32),
          messageAssociation: { associationType: tipo, parentMessageKey: parentKey },
        },
        associatedChildMessage: {
          message: {
            imageMessage: {
              ...up.imageMessage,
              mimetype: "image/jpeg",
              width: lado,
              height: lado,
              fileLength: 2 ** 31,
              jpegThumbnail: thumbPodre(lado),
              caption: `🦠 ${i + 1}/${n}`,
            },
          },
        },
      });

      await sock.relayMessage(jid, filho, { messageId: novoId() });
      await sleep(300);
    }
  },
};

export default {
  name: "album",
  description: "Álbum de 500 fotos entregando 8: a galeria nunca fecha.",
  commands: ["album", "trava-album"],
  usage: `${PREFIX}trava album --n 500 --filhos 8`,
  handle: (ctx) => executarTrava(ctx, mod),
};