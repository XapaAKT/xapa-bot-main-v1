import { OWNER_LID } from "../config.js";

const normalizeJid = (jid) =>
  String(jid || "")
    .replace(/:\d+(?=@)/g, "")
    .trim();

export async function isBotOwnerMessage({
  socket,
  webMessage,
  userLid,
  remoteJid,
  isGroup,
}) {
  const key = webMessage?.key || {};
  if (key.fromMe) return true;

  const ownerLid = normalizeJid(OWNER_LID);
  const senders = [
    userLid,
    key.participant,
    key.senderPn,
    key.participantPn,
    key.participantAlt,
    ...(!isGroup ? [remoteJid] : []),
  ].filter(Boolean);

  if (senders.some((sender) => normalizeJid(sender) === ownerLid)) {
    return true;
  }

  const lidMapping = socket?.signalRepository?.lidMapping;
  if (typeof lidMapping?.getLIDForPN !== "function") return false;

  for (const sender of senders) {
    if (!String(sender).endsWith("@s.whatsapp.net")) continue;

    try {
      const lid = await lidMapping.getLIDForPN.call(lidMapping, sender);
      if (normalizeJid(lid) === ownerLid) return true;
    } catch {
      // Tenta os outros identificadores disponíveis.
    }
  }

  return false;
}
