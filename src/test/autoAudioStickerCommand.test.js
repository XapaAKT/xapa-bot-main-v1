import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import autoAudioStickerCommand from "../commands/admin/auto-fa.js";
import * as database from "../utils/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const groupRestrictionsPath = path.resolve(
  __dirname,
  "..",
  "..",
  "database",
  "group-restrictions.json",
);

function restoreGroupRestrictions(backup) {
  if (backup !== undefined) {
    fs.writeFileSync(groupRestrictionsPath, backup);
  } else if (fs.existsSync(groupRestrictionsPath)) {
    fs.unlinkSync(groupRestrictionsPath);
  }
}

describe("AS command", () => {
  const testGroupId = "auto-audio-sticker-command-test@g.us";
  let groupRestrictionsBackup;

  before(() => {
    if (fs.existsSync(groupRestrictionsPath)) {
      groupRestrictionsBackup = fs.readFileSync(groupRestrictionsPath, "utf8");
    }

    database.deactivateAutoAudioStickerGroup(testGroupId);
  });

  after(() => {
    restoreGroupRestrictions(groupRestrictionsBackup);
  });

  it("supports AS and preserves the previous aliases", async () => {
    assert.equal(autoAudioStickerCommand.name, "as");
    assert.deepEqual(autoAudioStickerCommand.commands, [
      "as",
      "auto-fa",
      "auto-figurinhaaudio",
    ]);

    const replies = [];
    const commandProps = {
      isGroup: true,
      remoteJid: testGroupId,
      sendReply: async (message) => replies.push(message),
      sendSuccessReact: async () => {},
    };

    await autoAudioStickerCommand.handle({
      ...commandProps,
      args: ["on"],
    });
    assert.equal(database.isActiveAutoAudioStickerGroup(testGroupId), true);

    await autoAudioStickerCommand.handle({
      ...commandProps,
      args: ["0"],
    });
    assert.equal(database.isActiveAutoAudioStickerGroup(testGroupId), false);
    assert.match(replies[0], /Auto-FA ativado/);
    assert.match(replies[1], /Auto-FA desativado/);
  });
});
