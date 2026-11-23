import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { sendAudioSticker } from "../../services/audio-sticker.js";
import { getContent } from "../../utils/index.js";

export default {
  name: "audio-sticker",
  description: "Cria uma figurinha com áudio a partir de uma mensagem de áudio.",
  commands: ["audiosticker", "figurinhasom"],
  usage: `${PREFIX}audiosticker (responda a um áudio)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    remoteJid,
    socket,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
  }) => {
    const audioMessage = getContent(webMessage, "audio");

    if (!audioMessage) {
      throw new InvalidParameterError(
        "Marque ou responda a uma mensagem de áudio para criar a figurinha com som.",
      );
    }

    await sendWaitReact();
    await sendAudioSticker(socket, remoteJid, audioMessage);
    await sendSuccessReact();
  },
};
