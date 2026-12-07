import fs from "node:fs/promises";
import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { renderMusicCoverCard } from "../../services/music-cover-card.js";

export default {
  name: "test-music-cover",
  description: "Gera uma capa de teste para músicas a partir de uma imagem.",
  commands: ["test-music-cover", "music-cover-test", "testar-capa-musica"],
  usage: `${PREFIX}test-music-cover <título> - <artista> (responda a uma imagem)`,

  handle: async ({
    fullArgs,
    isReply,
    isImage,
    webMessage,
    downloadImage,
    sendImageFromBuffer,
    sendSuccessReact,
  }) => {
    const [title, artist] = (fullArgs || "").split(/\s+[-–—]\s+/, 2);
    if (!title?.trim()) {
      throw new InvalidParameterError(
        `Use: ${PREFIX}test-music-cover <título> - <artista>, respondendo a uma imagem.`,
      );
    }
    if (!isReply || !isImage) {
      throw new InvalidParameterError(
        "Responda a uma mensagem com imagem para usar como capa de teste.",
      );
    }

    let imagePath;
    try {
      imagePath = await downloadImage(webMessage, "test-music-cover");
      if (!imagePath) {
        throw new Error("Não foi possível baixar a imagem respondida.");
      }

      const { size } = await fs.stat(imagePath);
      if (size > 16 * 1024 * 1024) {
        throw new InvalidParameterError("A imagem da capa deve ter até 16 MB.");
      }

      const imageBuffer = await fs.readFile(imagePath);
      const card = await renderMusicCoverCard({
        imageBuffer,
        title: title.trim(),
        artist: artist?.trim(),
      });

      await sendImageFromBuffer(
        card,
        "🎧 Prévia de capa musical criada pelo ULQUIORRA-BOT.",
      );
      await sendSuccessReact();
    } finally {
      if (imagePath) await fs.rm(imagePath, { force: true });
    }
  },
};
