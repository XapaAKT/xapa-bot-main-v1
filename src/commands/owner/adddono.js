import { OWNER_LID, PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  addBotOwner,
  getBotOwners,
  removeBotOwner,
} from "../../utils/database.js";
import { isBotOwnerMessage } from "../../utils/isBotOwnerMessage.js";
import { warningLog } from "../../utils/logger.js";

const normalizeJid = (jid) =>
  typeof jid === "string" ? jid.replace(/:\d+(?=@)/g, "").trim() : "";

const isUserJid = (jid) => /^\d+@(lid|s\.whatsapp\.net)$/i.test(jid);

function parseTargetJid(value) {
  const jid = normalizeJid(value);
  if (isUserJid(jid)) return jid;

  if (/^[+()\d.\-\s]+$/.test(value || "")) {
    const digits = value.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15) {
      return `${digits}@s.whatsapp.net`;
    }
  }

  return "";
}

function getTargetIdentifiers({ args, mentionedJidList, replyLid, webMessage }) {
  const mentioned = (mentionedJidList || [])
    .map(parseTargetJid)
    .filter(Boolean);
  if (mentioned.length) return [...new Set(mentioned)];

  const contextInfo =
    webMessage?.message?.extendedTextMessage?.contextInfo ||
    webMessage?.message?.imageMessage?.contextInfo ||
    webMessage?.message?.videoMessage?.contextInfo ||
    webMessage?.message?.documentMessage?.contextInfo;
  const replied = [replyLid, contextInfo?.participantAlt]
    .map(parseTargetJid)
    .filter(Boolean);
  if (replied.length) return [...new Set(replied)];

  const argument = args?.[0];
  const target = parseTargetJid(argument || "");
  return target ? [target] : [];
}

async function resolveOwnerIdentifiers(identifiers, socket) {
  const resolved = new Set(identifiers);
  const getLIDForPN = socket?.signalRepository?.lidMapping?.getLIDForPN;

  for (const identifier of identifiers) {
    if (!identifier.endsWith("@s.whatsapp.net")) continue;
    if (typeof getLIDForPN !== "function") continue;

    try {
      const lid = normalizeJid(
        await getLIDForPN.call(socket.signalRepository.lidMapping, identifier),
      );
      if (isUserJid(lid) && lid.endsWith("@lid")) resolved.add(lid);
    } catch (error) {
      warningLog(`[adddono] Não foi possível resolver o LID do contato: ${error.message}`);
    }
  }

  if (![...resolved].some((identifier) => identifier.endsWith("@lid"))) {
    throw new WarningError(
      "Não consegui obter o LID desse contato. Mencione a pessoa no grupo ou tente responder a uma mensagem dela.",
    );
  }

  return [...resolved];
}

export default {
  name: "adddono",
  description: "Adiciona ou remove um usuário como dono do bot.",
  commands: ["adddono", "addowner", "removedono", "removeowner"],
  usage: `${PREFIX}adddono @usuario | ${PREFIX}removedono @usuario`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async (props) => {
    const {
      args,
      commandName,
      isGroup,
      mentionedJidList,
      remoteJid,
      replyLid,
      sendReply,
      socket,
      userLid,
      webMessage,
    } = props;

    if (
      !(await isBotOwnerMessage({
        socket,
        webMessage,
        userLid,
        remoteJid,
        isGroup,
        primaryOnly: true,
      }))
    ) {
      throw new WarningError("Apenas o dono principal pode gerenciar outros donos.");
    }

    const targetIdentifiers = getTargetIdentifiers({
      args,
      mentionedJidList,
      replyLid,
      webMessage,
    });
    if (!targetIdentifiers.length) {
      throw new InvalidParameterError(
        `Marque a pessoa, responda a uma mensagem dela ou informe o número. Exemplo: ${PREFIX}adddono @usuario`,
      );
    }

    const ownerIdentifiers = await resolveOwnerIdentifiers(targetIdentifiers, socket);
    const removing = ["removedono", "removeowner"].includes(commandName);
    const existingOwners = new Set(getBotOwners().map(normalizeJid));

    if (removing) {
      if (ownerIdentifiers.includes(normalizeJid(OWNER_LID))) {
        throw new WarningError("O dono principal não pode ser removido.");
      }
      if (!ownerIdentifiers.some((identifier) => existingOwners.has(identifier))) {
        throw new WarningError("Essa pessoa não está registrada como dona do bot.");
      }
      if (!removeBotOwner(ownerIdentifiers)) {
        throw new WarningError("Não foi possível remover esse dono.");
      }

      await sendReply(
        `✅ ${ownerIdentifiers.find((identifier) => identifier.endsWith("@lid"))} foi removido dos donos do bot.`,
      );
      return;
    }

    if (ownerIdentifiers.some((identifier) => existingOwners.has(identifier))) {
      throw new WarningError("Essa pessoa já é dona do bot.");
    }
    if (!addBotOwner(ownerIdentifiers)) {
      throw new WarningError("Não foi possível registrar esse dono.");
    }

    await sendReply(
      `✅ ${ownerIdentifiers.find((identifier) => identifier.endsWith("@lid"))} foi adicionado como dono do bot.`,
    );
  },
};
