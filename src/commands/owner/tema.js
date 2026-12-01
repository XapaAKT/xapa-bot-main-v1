import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  formatThemeAck,
  formatThemeSchemeList,
  getThemeImageSource,
  getThemeVideoSource,
  preparePhotoThemeSetting,
  prepareThemeVideoFrames,
  runThemeFrameSequence,
  sendChatTheme,
} from "../../utils/chatTheme.js";

export default {
  name: "tema",
  description:
    "Altera o tema do grupo por ID, foto ou sequência de frames de vídeo.",
  commands: ["tema", "temachat"],
  usage: `${PREFIX}tema <ID do tema|list> | responda a uma foto com ${PREFIX}tema foto | responda a um vídeo com ${PREFIX}tema frame | ${PREFIX}tema limpar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    isGroup,
    remoteJid,
    socket,
    webMessage,
    sendReply,
  }) => {
    const args = fullArgs?.trim() || "";
    if (/^(list|listar)$/i.test(args)) {
      await sendReply(formatThemeSchemeList());
      return;
    }

    if (!isGroup) {
      throw new WarningError("Este comando só pode ser usado em grupos.");
    }

    const botJids = [socket.user?.id, socket.user?.lid].filter(Boolean);
    if (/^frame$/i.test(args)) {
      const videoSource = getThemeVideoSource(webMessage, botJids);
      if (!videoSource) {
        throw new InvalidParameterError(
          `Responda a um vídeo com ${PREFIX}tema frame.`,
        );
      }

      await sendReply(
        "🎞️ Iniciando o efeito: 1 quadro por segundo, até 30 quadros (30 segundos). O processo para se o WhatsApp rejeitar ou não confirmar um quadro.",
      );
      const frames = await prepareThemeVideoFrames({
        socket,
        videoSource,
      });
      const attempts = await runThemeFrameSequence({
        socket,
        remoteJid,
        frames,
      });
      const acknowledged = attempts.filter(
        ({ status }) => status === "ACK_RECEIVED",
      ).length;
      const failedAttempt = attempts.find(
        ({ status }) => status !== "ACK_RECEIVED",
      );
      const finalStatus = failedAttempt
        ? failedAttempt.message || formatThemeAck(failedAttempt.result)
        : "Todos os quadros enviados receberam ACK.";

      await sendReply(
        [
          "🎞️ Efeito de frames finalizado",
          `Quadros extraídos: ${frames.length}/30`,
          `Pedidos com ACK: ${acknowledged}/${attempts.length}`,
          failedAttempt
            ? `Interrompido no quadro ${failedAttempt.frame}: ${finalStatus}`
            : finalStatus,
          "ACK confirma recebimento do pedido, não a exibição visual do fundo nos aparelhos.",
        ].join("\n"),
      );
      return;
    }

    const imageSource = getThemeImageSource(webMessage, botJids);
    const imageAction = /^(foto|imagem)$/i.test(args) || (!args && imageSource);

    if (imageAction) {
      if (!imageSource) {
        throw new InvalidParameterError(
          `Responda a uma foto com ${PREFIX}tema foto.`,
        );
      }

      const setting = await preparePhotoThemeSetting({
        socket,
        imageSource,
      });
      const result = await sendChatTheme(socket, remoteJid, setting);
      if (result.status !== "ACK_RECEIVED") {
        throw new WarningError(formatThemeAck(result));
      }

      await sendReply(
        `ACK recebido do WhatsApp para o pedido da foto. Isso confirma recebimento, não a aplicação visual do fundo.`,
      );
      return;
    }

    if (/^(limpar|reset|resetar)$/i.test(args)) {
      const result = await sendChatTheme(socket, remoteJid, {
        clearTheme: true,
      });
      if (result.status !== "ACK_RECEIVED") {
        throw new WarningError(formatThemeAck(result));
      }

      await sendReply(
        "ACK recebido do WhatsApp para limpar o tema; a aplicação visual ainda não foi confirmada.",
      );
      return;
    }

    if (!args) {
      throw new InvalidParameterError(
        `Use ${PREFIX}tema <ID do tema>, responda a uma foto com ${PREFIX}tema ou use ${PREFIX}tema limpar.`,
      );
    }

    const result = await sendChatTheme(socket, remoteJid, {
      colorSchemeId: args,
    });
    if (result.status !== "ACK_RECEIVED") {
      throw new WarningError(formatThemeAck(result));
    }

    await sendReply(
      `ACK recebido do WhatsApp para o tema ${args}; isso confirma recebimento, não a aplicação visual.`,
    );
  },
};
