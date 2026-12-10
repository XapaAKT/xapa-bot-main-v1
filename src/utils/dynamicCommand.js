/**
 * ⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧
 * 𝐃𝐈𝐑𝐄𝐂𝐈𝐎𝐍𝐀𝐃𝐎𝐑 𝐃𝐄 𝐂𝐎𝐌𝐀𝐍𝐃𝐎𝐒
 * ULQUIORRA-BOT
 * ⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧
 * @author Xapa
 */
import { BOT_EMOJI, ONLY_GROUP_ID, OWNER_LID } from "../config.js";
import {
  DangerError,
  InvalidParameterError,
  WarningError,
} from "../errors/index.js";
import {
  checkPermission,
  hasTypeAndCommand,
  isAdmin,
  isBotOwner,
  isLink,
  verifyPrefix,
} from "../middlewares/index.js";
import { processAutoAudioSticker } from "../services/audio-sticker.js";
import { processAutoSticker } from "../services/sticker.js";
import { badMacHandler } from "./badMacHandler.js";
import {
  getAutoResponderResponse,
  getPrefix,
  isActiveAntiLinkGroup,
  isActiveAutoAudioStickerGroup,
  isActiveAutoResponderGroup,
  isActiveAutoStickerGroup,
  isActiveGroup,
  isActiveOnlyAdmins,
  isActiveRpgGroup,
  isActiveSusGroup,
} from "./database.js";
import { findCommandImport } from "./index.js";
import { isBotOwnerMessage } from "./isBotOwnerMessage.js";
import { errorLog } from "./logger.js";
import { isVip } from "./vip.js";
import { personalityMessages } from "./personality.js";

// READMORE PADRÃO OCULTO
const rm = '\u200e'.repeat(4001);

// ============================================================
// CONTROLE DE NOTIFICAÇÃO DE GRUPOS DESATIVADOS
// ============================================================

const inactiveGroupNotificationCooldown = new Map(); // Cooldown por grupo
const COOLDOWN_NOTIFICATION_MS = 60000; // 1 minuto entre notificações

async function notifyOwnerInactiveGroup(socket, remoteJid, userLid, fullMessage) {
  try {
    // Verifica cooldown para não spammar o owner
    const now = Date.now();
    const lastNotification = inactiveGroupNotificationCooldown.get(remoteJid) || 0;
    
    if (now - lastNotification < COOLDOWN_NOTIFICATION_MS) {
      return; // Ainda está em cooldown
    }

    inactiveGroupNotificationCooldown.set(remoteJid, now);

    // Tira o nome do grupo
    let groupName = remoteJid;
    try {
      const groupMetadata = await socket.groupMetadata(remoteJid);
      groupName = groupMetadata?.subject || remoteJid;
    } catch (error) {
      console.error("[NOTIFY GROUP] Erro ao pegar nome do grupo", error.message);
    }

    // Tira o nome/número de quem tentou usar o comando
    let participantName = userLid || "Desconhecido";
    try {
      const groupMetadata = await socket.groupMetadata(remoteJid);
      const participant = groupMetadata?.participants?.find((p) => p.id === userLid);
      participantName = participant?.name || userLid || "Desconhecido";
    } catch (error) {
      console.error("[NOTIFY GROUP] Erro ao pegar nome do participante", error.message);
    }

    // Formata a mensagem
    const message = `⛧━━━━━<⛧>━━━━━⛓️
╠━━━፝֟━̷━🩸━━╮
┃ 🚫 𝐁𝐎𝐓 𝐃𝐄𝐒𝐀𝐓𝐈𝐕𝐀𝐃𝐎
┃
┃ 📍 𝐆𝐫𝐮𝐩𝐨: ${groupName}
┃ 👤 𝐔𝐬𝐮𝐚́𝐫𝐢𝐨: ${participantName}
┃ 💬 𝐂𝐨𝐦𝐚𝐧𝐝𝐨: ${fullMessage}
┃
┃ 🔧 𝐀𝐭𝐢𝐯𝐞 𝐜𝐨𝐦 /${getPrefix(remoteJid)}on
╰━━━፝֟━̷━🩸━━╯
⛧━━━━━<⛧>━━━━━⛓️`;

    // Envia para o owner via privado
    await socket.sendMessage(OWNER_LID, { text: message });
  } catch (error) {
    console.error("[NOTIFY GROUP ERROR]", error.message);
  }
}

export async function dynamicCommand(paramsHandler, startProcess) {
  const {
    commandName,
    fullMessage,
    prefix,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendWarningReply,
    socket,
    userLid,
    webMessage,
  } = paramsHandler;

  if (!socket) {
    console.error("⛧ [ULQUIORRA-BOT] Socket inválido");
    return;
  }

  const isGroup = remoteJid?.endsWith("@g.us");
  const activeGroup = isGroup ? isActiveGroup(remoteJid) : false;
  const normalizedFullMessage = fullMessage?.trim();
  const isHeartSaveTrigger =
    normalizedFullMessage?.replace(/\uFE0F/g, "") === "❤";
  let foundCommand = await findCommandImport(
    isHeartSaveTrigger ? "rsrskk" : commandName,
  );

  if (
    (!foundCommand?.command ||!hasTypeAndCommand(foundCommand)) &&
    normalizedFullMessage &&
    !isHeartSaveTrigger
  ) {
    foundCommand = await findCommandImport(normalizedFullMessage);
  }

  let { type, command } = foundCommand;
  const isNoPrefixCommand = command?.noPrefix === true || command?.isEmojiCommand === true;
  const worksWhenGroupInactive =
    command?.name === "salvar" && command?.noPrefix === true;
  const messageHasPrefix = verifyPrefix(prefix, remoteJid);

  // ANTI-LINK OCULTO
  if (activeGroup && isActiveAntiLinkGroup(remoteJid) && isLink(fullMessage)) {
    if (!userLid) return;
    if (!(await isAdmin({ remoteJid, userLid, socket }))) {
      await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");
      await sendReply(
        "⛓ Você foi removido por enviar um link. Consulte as regras antes de voltar.",
      );
      await socket.sendMessage(remoteJid, {
        delete: {
          remoteJid, fromMe: false,
          id: webMessage.key.id,
          participant: webMessage.key.participant,
        },
      });
      return;
    }
  }

  if (activeGroup && isActiveAutoAudioStickerGroup(remoteJid)) {
    try {
      const processed = await processAutoAudioSticker(paramsHandler);
      if (processed) return;
    } catch (error) {
      if (error instanceof WarningError) {
        await sendWarningReply(error.message);
      } else {
        errorLog(`Erro no auto-FA: ${error.message}`);
        await sendErrorReply(
          `Não foi possível criar a figurinha com áudio: ${error.message}`,
        );
      }
      return;
    }
  }

  if (activeGroup && isActiveAutoStickerGroup(remoteJid)) {
    const processed = await processAutoSticker(paramsHandler);
    if (processed) return;
  }

  const vipCanUseBan = command?.name === "ban" && isVip(userLid);

  if (ONLY_GROUP_ID && ONLY_GROUP_ID!== remoteJid && !worksWhenGroupInactive) return;

  if (activeGroup) {
    if ((!messageHasPrefix &&!isNoPrefixCommand) ||!hasTypeAndCommand({ type, command })) {
      if (isActiveAutoResponderGroup(remoteJid)) {
        const response = getAutoResponderResponse(fullMessage);
        if (response) await sendReply(response);
      }

      if (fullMessage.toLocaleLowerCase().includes("prefixo")) {
        await sendReact(BOT_EMOJI);
        const groupPrefix = getPrefix(remoteJid);
        await sendReply(
          `𖤐 O prefixo deste grupo é ${groupPrefix}. Use ${groupPrefix}menu para consultar os comandos.`,
        );
      }
      return;
    }

    if (!vipCanUseBan &&!(await checkPermission({ type,...paramsHandler }))) {
      await sendErrorReply(personalityMessages.permissionDenied);
      return;
    }

    if (isActiveOnlyAdmins(remoteJid) &&!(await isAdmin({ remoteJid, userLid, socket })) &&!vipCanUseBan) {
      await sendWarningReply(personalityMessages.adminsOnly);
      return;
    }
  }

  // GRUPO DESATIVADO
  if (
    isGroup &&
    !isBotOwner({ userLid }) &&
    !activeGroup &&
    !worksWhenGroupInactive
  ) {
    if ((messageHasPrefix || isNoPrefixCommand) && hasTypeAndCommand({ type, command })) {
      if (command.name!== "on") {
        // Notifica o owner que o bot está desativado neste grupo (sem enviar mensagem no grupo)
        await notifyOwnerInactiveGroup(socket, remoteJid, userLid, fullMessage);
        return;
      }

      if (!vipCanUseBan &&!(await checkPermission({ type,...paramsHandler }))) {
        await sendErrorReply(personalityMessages.permissionDenied);
        return;
      }
    } else { return; }
  }

  if (!messageHasPrefix &&!isNoPrefixCommand) return;

  if (remoteJid?.endsWith("@g.us") && isActiveRpgGroup(remoteJid)) {
    const rpgAliases = new Map([
      ["perfil", "rpgperfil"],
      ["classe", "rpgclasse"],
      ["profissao", "rpgprofissao"],
      ["explorar", "rpgexplorar"],
      ["batalha", "rpgbatalha"],
      ["monstro", "rpgbatalha"],
      ["ataca", "rpgatacar"],
      ["atacar", "rpgatacar"],
      ["fugir", "rpgfugir"],
      ["loja", "rpgloja"],
      ["comprar", "rpgcomprar"],
      ["mochila", "rpginventario"],
      ["inventario", "rpginventario"],
      ["ajuda", "rpghelp"],
      ["help", "rpghelp"],
    ]);
    const rpgCommandName = rpgAliases.get(commandName);
    if (rpgCommandName) {
      const rpgCommand = await findCommandImport(rpgCommandName);
      type = rpgCommand.type;
      command = rpgCommand.command;
    }

    const rpgControlCommands = new Set(["rpg", "sus", "off", "on", "perfil"]);
    if (!command?.requiresRpg && !rpgControlCommands.has(command?.name)) {
      await sendWarningReply("⚔ O modo RPG está ativo neste grupo. Use os comandos da aventura ou consulte /rpghelp.");
      return;
    }
  }

  if (command?.requiresRpg && remoteJid?.endsWith("@g.us") && !isActiveRpgGroup(remoteJid)) {
    await sendWarningReply("⚔ O modo RPG está desativado neste grupo. Um administrador pode usar /rpg on.");
    return;
  }
  if (command?.requiresSus && remoteJid?.endsWith("@g.us") && !isActiveSusGroup(remoteJid)) {
    await sendWarningReply("⚙ Os comandos SUS estão desativados neste grupo. Um administrador pode usar /sus on.");
    return;
  }

  const groupPrefix = getPrefix(remoteJid);

  if (fullMessage === groupPrefix) {
    await sendReact(BOT_EMOJI);
    await sendReply(
      `𖤐 Esse é o prefixo do grupo: ${groupPrefix}. Consulte ${groupPrefix}menu.`,
    );
    return;
  }

  if (!hasTypeAndCommand({ type, command })) {
    await sendWarningReply(personalityMessages.unknownCommand(groupPrefix));
    return;
  }

  if (command.disabledReason) {
    await sendWarningReply(
      personalityMessages.disabledCommand(command.disabledReason),
    );
    return;
  }

  if (
    type === "owner" &&
    !(await isBotOwnerMessage(paramsHandler))
  ) {
    await sendWarningReply(personalityMessages.ownerOnly);
    return;
  }

  try {
    await command.handle({...paramsHandler, type, startProcess });
  } catch (error) {
    if (badMacHandler.handleError(error, `command:${command?.name}`)) {
      await sendWarningReply(personalityMessages.temporaryFailure);
      return;
    }
    if (badMacHandler.isSessionError(error)) {
      errorLog(`⛧ 𝐒𝐞𝐬𝐬𝐚̃𝐨 𝐟𝐚𝐥𝐡𝐨𝐮 :: ${error.message}`);
      await sendWarningReply(personalityMessages.sessionFailure);
      return;
    }
    if (error instanceof InvalidParameterError) {
      await sendWarningReply(`⚙ Parâmetros inválidos: ${error.message}`);
    } else if (error instanceof WarningError) {
      await sendWarningReply(`𖤐 ${error.message}`);
    } else if (error instanceof DangerError) {
      await sendErrorReply(`⚙ ${error.message}`);
    } else if (error.isAxiosError) {
      const url = error.config?.url || "URL desconhecida";
      const isSpiderAPIError = url.includes("api.spiderx.com.br");
      await sendErrorReply(
        personalityMessages.apiFailure(
          isSpiderAPIError ? "Spider X" : "integrado",
        ),
      );
    } else {
      errorLog("⛧ 𝐄𝐑𝐑𝐎 𝐀𝐎 𝐄𝐗𝐄𝐂𝐔𝐓𝐀𝐑", error);
      await sendErrorReply(personalityMessages.commandFailure);
    }
  }
}