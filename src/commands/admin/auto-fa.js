import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  activateAutoAudioStickerGroup,
  deactivateAutoAudioStickerGroup,
  isActiveAutoAudioStickerGroup,
} from "../../utils/database.js";

const STATES = new Map([
  ["on", true],
  ["1", true],
  ["off", false],
  ["0", false],
]);

export default {
  name: "as",
  description: "Ativa ou desativa a criação automática de figurinhas com áudio.",
  commands: ["as", "auto-fa", "auto-figurinhaaudio"],
  usage: `${PREFIX}as <on|off|1|0>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    isGroup,
    remoteJid,
    sendReply,
    sendSuccessReact,
  }) => {
    if (!isGroup || !remoteJid?.endsWith("@g.us")) {
      throw new WarningError("O auto-FA só pode ser configurado em grupos.");
    }

    if (args.length !== 1 || !STATES.has(args[0].toLowerCase())) {
      throw new InvalidParameterError(
        `Use ${PREFIX}as on|off ou ${PREFIX}as 1|0.`,
      );
    }

    const enabled = STATES.get(args[0].toLowerCase());
    if (isActiveAutoAudioStickerGroup(remoteJid) === enabled) {
      throw new WarningError(
        `O auto-FA já está ${enabled ? "ativado" : "desativado"} neste grupo.`,
      );
    }

    if (enabled) {
      activateAutoAudioStickerGroup(remoteJid);
    } else {
      deactivateAutoAudioStickerGroup(remoteJid);
    }

    await sendSuccessReact();
    await sendReply(
      enabled
        ? "Auto-FA ativado. Vídeos com até 10 segundos e áudio serão enviados como figurinhas com som."
        : "Auto-FA desativado neste grupo.",
    );
  },
};
