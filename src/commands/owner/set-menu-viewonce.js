import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { setMenuViewOnce } from "../../utils/database.js";

const VIEW_ONCE_STATES = new Map([
  ["1", true],
  ["ativar", true],
  ["on", true],
  ["0", false],
  ["desativar", false],
  ["off", false],
]);

export default {
  name: "set-menu-viewonce",
  description: "Ativa ou desativa a visualização única dos menus.",
  commands: ["set-menu-viewonce", "set-menu-view-once", "menu-viewonce"],
  usage: `${PREFIX}set-menu-viewonce <1|0>`,

  handle: async ({ args, sendSuccessReply }) => {
    const state = args[0]?.toLowerCase();
    const enabled = VIEW_ONCE_STATES.get(state);

    if (enabled === undefined || args.length !== 1) {
      throw new InvalidParameterError(
        `Use 1 para ativar ou 0 para desativar. Exemplo: ${PREFIX}set-menu-viewonce 0`,
      );
    }

    setMenuViewOnce(enabled);
    await sendSuccessReply(
      enabled
        ? "Visualização única ativada para os menus."
        : "Visualização única desativada para os menus; eles poderão ser vistos novamente.",
    );
  },
};
