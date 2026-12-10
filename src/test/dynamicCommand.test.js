import assert from "node:assert/strict";
import { it } from "node:test";
import { dynamicCommand } from "../utils/dynamicCommand.js";

it("processes prefixed commands in private chats", async () => {
  const warnings = [];

  await dynamicCommand({
    commandName: "commandenotfound",
    fullMessage: "¡commandenotfound",
    prefix: "¡",
    remoteJid: "5511999999999@s.whatsapp.net",
    socket: {},
    userLid: "5511999999999@s.whatsapp.net",
    sendWarningReply: async (message) => warnings.push(message),
  });

  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /¡menu/);
  assert.match(warnings[0], /não consta nos meus registros/);
});

it("blocks owner commands in private chats for non-owners", async () => {
  const warnings = [];
  const userJid = "5511999999999@s.whatsapp.net";

  await dynamicCommand({
    commandName: "adddono",
    fullMessage: "¡adddono",
    prefix: "¡",
    remoteJid: userJid,
    socket: {},
    userLid: userJid,
    webMessage: {
      key: { remoteJid: userJid, participant: userJid },
    },
    sendWarningReply: async (message) => warnings.push(message),
  });

  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Apenas o dono do bot/);
});
