import { PREFIX } from "../../config.js";
import { DangerError, WarningError } from "../../errors/index.js";

const META_AI_JID = "867051314767696@bot";

export default {
  name: "MetaAI",
  description: "Adiciona a Meta AI ao grupo.",
  commands: ["metaai"],
  usage: `${PREFIX}metaai`,

  handle: async ({ socket, remoteJid, isGroup, sendReply, sendSuccessReact }) => {
    if (!isGroup) {
      throw new WarningError("Só funciona em grupos.");
    }

    try {
      await socket.groupParticipantsUpdate(remoteJid, [META_AI_JID], "add");
    } catch (error) {
      throw new DangerError(`Falha ao adicionar: ${error?.message || "erro desconhecido"}`);
    }

    await sendSuccessReact();
    await sendReply("Meta AI adicionada.");
  },
};