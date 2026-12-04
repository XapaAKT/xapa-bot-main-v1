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
});
