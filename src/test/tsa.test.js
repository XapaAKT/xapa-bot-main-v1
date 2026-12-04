import assert from "node:assert/strict";
import { it } from "node:test";
import tsaCommand, {
  isTsaTrigger,
  tratarReacao,
} from "../commands/owner/tsa.js";
import setTsaCommand from "../commands/owner/set-tsa.js";
import { WarningError } from "../errors/index.js";
import { OWNER_LID } from "../config.js";
import { isBotOwnerMessage } from "../utils/isBotOwnerMessage.js";

it("ignores the TSA trigger when another person reacts", async () => {
  let relayCount = 0;
  const remoteJid = "123456789@g.us";

  const handled = await tratarReacao({
    socket: {
      relayMessage: async () => {
        relayCount += 1;
      },
    },
    remoteJid,
    isGroup: true,
    webMessage: {
      key: {
        remoteJid,
        participant: "5511999999999@s.whatsapp.net",
        fromMe: false,
      },
      message: {
        reactionMessage: {
          text: "⛓️",
          key: { remoteJid, id: "target-message" },
        },
      },
    },
  });

  assert.equal(handled, false);
  assert.equal(relayCount, 0);
});

it("restricts the TSA commands to the configured owner", async () => {
  const props = {
    socket: {},
    remoteJid: "123456789@g.us",
    isGroup: true,
    userLid: "5511999999999@s.whatsapp.net",
    webMessage: { key: { fromMe: false } },
    args: [],
    isReply: false,
  };

  await assert.rejects(tsaCommand.handle(props), WarningError);
  await assert.rejects(setTsaCommand.handle(props), WarningError);
});

it("recognizes the owner when WhatsApp identifies them by phone JID", async () => {
  const isOwner = await isBotOwnerMessage({
    socket: {
      signalRepository: {
        lidMapping: {
          getLIDForPN: async () => OWNER_LID,
        },
      },
    },
    isGroup: true,
    webMessage: {
      key: {
        participant: "5511999999999@s.whatsapp.net",
        fromMe: false,
      },
    },
  });

  assert.equal(isOwner, true);
});

it("recognizes TSA triggers with or without the emoji variation selector", () => {
  assert.equal(isTsaTrigger("⛓️"), true);
  assert.equal(isTsaTrigger("⛓"), true);
  assert.equal(isTsaTrigger("🦇"), true);
  assert.equal(isTsaTrigger("🔥"), false);
});
