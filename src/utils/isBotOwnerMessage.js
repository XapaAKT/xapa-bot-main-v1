import { OWNER_LID } from "../config.js";
import { getBotOwners } from "./database.js";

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
  primaryOnly = false,
}) {
  const key = webMessage?.key || {};
  if (key.fromMe) return true;

  const ownerLids = new Set(
    (primaryOnly ? [OWNER_LID] : getBotOwners())
      .map(normalizeJid)
      .filter(Boolean),
  );
  const senders = [
    userLid,
    key.participant,
    key.senderPn,
    key.participantPn,
    key.participantAlt,
    ...(!isGroup ? [remoteJid] : []),
  ].filter(Boolean);

  if (senders.some((sender) => ownerLids.has(normalizeJid(sender)))) {
    return true;
  }

  const lidMapping = socket?.signalRepository?.lidMapping;
  if (typeof lidMapping?.getLIDForPN !== "function") return false;

  for (const sender of senders) {
    if (!String(sender).endsWith("@s.whatsapp.net")) continue;

    try {
      const lid = await lidMapping.getLIDForPN.call(lidMapping, sender);
      if (ownerLids.has(normalizeJid(lid))) return true;
    } catch {
      // Tenta os outros identificadores disponíveis.
    }
  }

  return false;
}
