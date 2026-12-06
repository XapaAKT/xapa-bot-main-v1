import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import sharp from "sharp";
import testMusicCover from "../commands/owner/test-music-cover.js";
import { renderMusicCoverCard } from "../services/music-cover-card.js";

describe("renderMusicCoverCard", () => {
  it("renders a square PNG with the supplied cover image", async () => {
    const imageBuffer = await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 3,
        background: { r: 70, g: 90, b: 140 },
      },
    })
      .png()
      .toBuffer();

    const result = await renderMusicCoverCard({
      imageBuffer,
      title: "Luzes da madrugada",
      artist: "Artista teste",
    });
    const metadata = await sharp(result).metadata();

    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 1200);
  });

  it("rejects an empty cover image", async () => {
    await assert.rejects(
      renderMusicCoverCard({
        imageBuffer: Buffer.alloc(0),
        title: "Faixa",
        artist: "Artista",
      }),
      /buffer não vazio/,
    );
  });

  it("uses a replied image and removes its temporary download", async () => {
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), "xic-music-cover-test-"),
    );
    const imagePath = path.join(directory, "cover.png");
    const imageBuffer = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: 90, g: 120, b: 160 },
      },
    })
      .png()
      .toBuffer();
    await fs.writeFile(imagePath, imageBuffer);

    try {
      let sentImage;
      await testMusicCover.handle({
        fullArgs: "Faixa de teste - Artista teste",
        isReply: true,
        isImage: true,
        webMessage: {},
        downloadImage: async () => imagePath,
        sendImageFromBuffer: async (buffer) => {
          sentImage = buffer;
        },
        sendSuccessReact: async () => {},
      });

      assert.ok(Buffer.isBuffer(sentImage));
      await assert.rejects(fs.readFile(imagePath), { code: "ENOENT" });
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
