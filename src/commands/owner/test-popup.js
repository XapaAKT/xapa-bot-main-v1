import { PREFIX, BOT_NAME } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";

const CORPO = "tenta sair agora kjkjkjk\n\nCada OK abre o próximo. Use --max para definir o teto.";
const RODAPE = "🦠 loop de alerta — ULQUIORRA-BOT";
const MAX_PADRAO = 25;
const MAX_TETO = 999;

const botao = (n, max) => ({
  quickReplyButton: { displayText: "OK", id: `popup-ok:${n}:${max}` },
});

function montar(n, max, titulo) {
  return {
    templateMessage: {
      hydratedTemplate: {
        hydratedTitleText: `${titulo} — ${n}/${max}`,
        hydratedContentText: CORPO,
        hydratedFooterText: RODAPE,
        hydratedButtons: [botao(n, max)],
        templateId: "xic-popup",
      },
    },
  };
}

export async function tratarRespostaPopup({ socket, remoteJid, webMessage }) {
  const msg = webMessage?.message;

  const id =
    msg?.templateButtonReplyMessage?.selectedId ??
    msg?.buttonsResponseMessage?.selectedButtonId ??
    null;

  if (!id || !String(id).startsWith("popup-ok:")) return false;

  const [, nBruto, maxBruto] = String(id).split(":");
  const n = Number(nBruto) || 1;
  const max = Math.min(Number(maxBruto) || MAX_PADRAO, MAX_TETO);

  if (n >= max) return true;

  await socket
    .relayMessage(remoteJid, montar(n + 1, max, BOT_NAME), {})
    .catch(() => {});

  return true;
}

export default {
  name: "test-popup",
  description: "Loop de diálogo nativo com o nome do bot, estilo alert infinito.",
  commands: ["test-popup", "testpopup", "popup-teste"],
  usage: `${PREFIX}test-popup [--max 25]`,

  handle: async ({ socket, remoteJid, args, sendSuccessReact }) => {
    const idx = args.findIndex((a) => a === "--max");
    const max = Math.min(Number(args[idx + 1]) || MAX_PADRAO, MAX_TETO);

    if (max < 1) {
      throw new InvalidParameterError(`Use: ${PREFIX}test-popup --max 25`);
    }

    await sendSuccessReact();
    await socket.relayMessage(remoteJid, montar(1, max, BOT_NAME), {});
  },
};