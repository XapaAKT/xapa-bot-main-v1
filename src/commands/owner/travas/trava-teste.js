import { PREFIX } from "../../../config.js";

export default {
  name: "travateste",
  description: "Verifica se o carregador encontra comandos de trava.",
  commands: ["travateste"],
  usage: `${PREFIX}travateste`,

  handle: async ({ sendReply }) => {
    await sendReply("carregador ok");
  },
};