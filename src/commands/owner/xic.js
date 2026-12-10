import { PREFIX } from "../../config.js";
import { BOT_IDENTITY } from "../../utils/personality.js";

export default {
  name: "xic",
  description: "Registro de identidade do ULQUIORRA-BOT",
  commands: ["xic"],
  usage: `${PREFIX}xic`,

  handle: async ({ sendReply }) => {
    await sendReply(`
𖤐 ${BOT_IDENTITY}

Sistemas ativos. O caos pode continuar.
`);
  },
};