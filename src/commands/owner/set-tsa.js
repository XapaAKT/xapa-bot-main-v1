import fs from "node:fs/promises";
import { PREFIX } from "../../config.js";
import {
  DangerError,
  InvalidParameterError,
  WarningError,
} from "../../errors/index.js";
import { setTsaSticker } from "../../utils/database.js";
import { isBotOwnerMessage } from "../../utils/isBotOwnerMessage.js";
import { getContent } from "../../utils/index.js";

const MAX_STICKER_BYTES = 1024 * 1024;

export default {
  name: "set-tsa",
  description: "Define a figurinha usada pelo gatilho de reação do TSA.",
  commands: ["set-tsa"],
  usage: `${PREFIX}set-tsa (responda a uma figurinha)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    socket,
    webMessage,
    userLid,
    remoteJid,
    isGroup,
    downloadSticker,
    sendSuccessReply,
  }) => {
    if (
      !(await isBotOwnerMessage({
        socket,
        webMessage,
        userLid,
        remoteJid,
        isGroup,
      }))
    ) {
      throw new WarningError("Apenas o dono do bot pode usar este comando.");
    }

    if (!getContent(webMessage, "sticker")) {
      throw new InvalidParameterError(
        `Responda a uma figurinha com ${PREFIX}set-tsa.`,
      );
    }

    let stickerPath;
    try {
      stickerPath = await downloadSticker(webMessage, `tsa-${Date.now()}`);
      if (!stickerPath) {
        throw new DangerError("Não foi possível baixar a figurinha selecionada.");
      }

      const sticker = await fs.readFile(stickerPath);
      if (!sticker.length) {
        throw new DangerError("A figurinha selecionada está vazia.");
      }
      if (sticker.length > MAX_STICKER_BYTES) {
        throw new DangerError("A figurinha selecionada ultrapassa 1 MB.");
      }

      setTsaSticker(sticker.toString("base64"));
    } finally {
      if (stickerPath) await fs.rm(stickerPath, { force: true });
    }

    await sendSuccessReply(
      `Figurinha do TSA atualizada. Reaja com ⛓️ para usá-la.`,
    );
  },
};
