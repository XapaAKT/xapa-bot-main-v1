import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import sharp from "sharp";
import figsomCommand from "../commands/member/personalizado/figsom.js";
import { getContent } from "../utils/index.js";

it("saves the sticker quoted inside ephemeral messages as the selected sticker", async () => {
  const userLid = "figsom-selection-test";
  const cachePath = path.join(
    process.cwd(),
    "database",
    "tmp",
    `figsom-${userLid}.webp`,
  );
  const downloadedPath = path.join(os.tmpdir(), `figsom-${Date.now()}.webp`);
  const sticker = await sharp({
    create: {
      width: 1,
      height: 1,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .webp()
    .toBuffer();

  await fs.writeFile(downloadedPath, sticker);

  try {
    let successReply = false;
    let errorReply = false;

    await figsomCommand.handle({
      socket: {},
      remoteJid: "5511999999999@s.whatsapp.net",
      userLid,
      webMessage: {
        key: { remoteJid: "5511999999999@s.whatsapp.net" },
        message: {
          ephemeralMessage: {
            message: {
              extendedTextMessage: {
                text: "¡figsom",
                contextInfo: {
                  quotedMessage: {
                    ephemeralMessage: {
                      message: {
                        stickerMessage: { mimetype: "image/webp" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      downloadSticker: async (message) => {
        assert.deepEqual(
          getContent(message, "sticker"),
          { mimetype: "image/webp" },
        );
        return downloadedPath;
      },
      downloadAudio: async () => null,
      downloadImage: async () => null,
      sendReply: async () => {
        successReply = true;
      },
      sendErrorReply: async () => {
        errorReply = true;
      },
      sendSuccessReact: async () => {},
      sendErrorReact: async () => {},
    });

    assert.equal(errorReply, false);
    assert.deepEqual(await fs.readFile(cachePath), sticker);
    assert.equal(successReply, true);
  } finally {
    await fs.rm(downloadedPath, { force: true });
    await fs.rm(cachePath, { force: true });
  }
});
