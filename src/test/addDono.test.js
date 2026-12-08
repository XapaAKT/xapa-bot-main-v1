import assert from "node:assert/strict";
import { it } from "node:test";
import { OWNER_LID } from "../config.js";
import addDonoCommand from "../commands/owner/adddono.js";
import {
  getBotOwners,
  removeBotOwner,
} from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { isBotOwnerMessage } from "../utils/isBotOwnerMessage.js";
import { isBotOwner } from "../middlewares/index.js";

it("adds a LID as an owner and restricts owner grants to the primary owner", async () => {
  const suffix = `${Date.now()}123`;
  const targetLid = `${suffix}@lid`;
  const targetPhone = `${suffix}@s.whatsapp.net`;
  const addedIdentifiers = [targetLid, targetPhone];
  const groupJid = "123456789-123456789@g.us";
  const replies = [];

  removeBotOwner(addedIdentifiers);

  try {
    await addDonoCommand.handle({
      args: [],
      isGroup: true,
      mentionedJidList: [targetPhone],
      remoteJid: groupJid,
      replyLid: null,
      sendReply: async (message) => replies.push(message),
      socket: {
        signalRepository: {
          lidMapping: {
            getLIDForPN: async () => targetLid,
          },
        },
      },
      userLid: OWNER_LID,
      webMessage: {
        key: { participant: OWNER_LID, remoteJid: groupJid },
      },
    });

    assert.ok(getBotOwners().includes(targetLid));
    assert.equal(isBotOwner({ userLid: targetLid }), true);
    assert.match(replies[0], /adicionado como dono do bot/);
    assert.equal(
      await isBotOwnerMessage({
        userLid: targetLid,
        webMessage: { key: { participant: targetLid } },
        primaryOnly: true,
      }),
      false,
    );

    const ownerWarnings = [];
    await dynamicCommand({
      commandName: "adddono",
      fullMessage: "¡adddono",
      prefix: "¡",
      remoteJid: targetPhone,
      socket: {},
      userLid: targetLid,
      webMessage: {
        key: { remoteJid: targetPhone, participant: targetLid },
      },
      sendWarningReply: async (message) => ownerWarnings.push(message),
    });
    assert.match(ownerWarnings[0], /Apenas o dono principal/);

    const removalReplies = [];
    await addDonoCommand.handle({
      args: [],
      commandName: "removedono",
      isGroup: true,
      mentionedJidList: [targetPhone],
      remoteJid: groupJid,
      replyLid: null,
      sendReply: async (message) => removalReplies.push(message),
      socket: {
        signalRepository: {
          lidMapping: {
            getLIDForPN: async () => targetLid,
          },
        },
      },
      userLid: OWNER_LID,
      webMessage: {
        key: { participant: OWNER_LID, remoteJid: groupJid },
      },
    });
    assert.equal(isBotOwner({ userLid: targetLid }), false);
    assert.match(removalReplies[0], /removido dos donos do bot/);

    const aliasWarnings = [];
    const primaryPhone = "5511999999999@s.whatsapp.net";
    await dynamicCommand({
      commandName: "removedono",
      fullMessage: "¡removedono",
      prefix: "¡",
      remoteJid: primaryPhone,
      socket: {},
      userLid: OWNER_LID,
      webMessage: {
        key: { remoteJid: primaryPhone, participant: OWNER_LID },
      },
      sendWarningReply: async (message) => aliasWarnings.push(message),
    });
    assert.match(aliasWarnings[0], /Marque a pessoa/);

    await assert.rejects(
      addDonoCommand.handle({
        args: [],
        commandName: "removedono",
        isGroup: true,
        mentionedJidList: [OWNER_LID],
        remoteJid: groupJid,
        sendReply: async () => {},
        socket: {},
        userLid: OWNER_LID,
        webMessage: {
          key: { participant: OWNER_LID, remoteJid: groupJid },
        },
      }),
      /O dono principal não pode ser removido/,
    );

    await assert.rejects(
      addDonoCommand.handle({
        args: [],
        isGroup: true,
        mentionedJidList: [`9988776655@lid`],
        remoteJid: groupJid,
        sendReply: async () => {},
        socket: {},
        userLid: targetLid,
        webMessage: {
          key: { participant: targetLid, remoteJid: groupJid },
        },
      }),
      /Apenas o dono principal/,
    );
  } finally {
    removeBotOwner(addedIdentifiers);
  }
});
