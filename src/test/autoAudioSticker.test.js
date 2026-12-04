import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { it } from "node:test";
import { proto } from "baileys";
import { WarningError } from "../errors/index.js";
import { processAutoAudioSticker } from "../services/audio-sticker.js";

const executeFile = promisify(execFile);

it("creates an audio sticker at the 10-second limit", async () => {
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), "auto-fa-test-"));
  const videoPath = path.join(tempDirectory, "input.mp4");
  let relayedMessage;

  try {
    await executeFile(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=red:s=64x64:r=12:d=10",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=48000:duration=10",
        "-shortest",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        videoPath,
      ],
      { windowsHide: true },
    );

    const processed = await processAutoAudioSticker({
      socket: {
        waUploadToServer: async () => ({
          mediaUrl: "https://example.test/media",
          directPath: "/media",
        }),
        relayMessage: async (_remoteJid, message) => {
          relayedMessage = message;
        },
      },
      remoteJid: "123456789@g.us",
      webMessage: {
        key: { fromMe: false },
        message: { videoMessage: { seconds: 10 } },
      },
      downloadVideo: async () => videoPath,
    });

    assert.equal(processed, true);
    const decoded = proto.Message.decode(
      proto.Message.encode(relayedMessage).finish(),
    );
    const stickerMessage =
      decoded.audioStickerMessage.message.stickerMessage;

    assert.equal(stickerMessage.isAnimated, true);
    assert.equal(stickerMessage.audioMessage.mimetype, "audio/ogg; codecs=opus");
    assert.equal(stickerMessage.audioMessage.seconds, 10);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});

it("rejects videos longer than 10 seconds", async () => {
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), "auto-fa-limit-"));
  const videoPath = path.join(tempDirectory, "input.mp4");

  try {
    await executeFile(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=red:s=64x64:r=12:d=11",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        videoPath,
      ],
      { windowsHide: true },
    );

    await assert.rejects(
      processAutoAudioSticker({
        socket: {},
        remoteJid: "123456789@g.us",
        webMessage: {
          key: { fromMe: false },
          message: { videoMessage: { seconds: 11 } },
        },
        downloadVideo: async () => videoPath,
      }),
      WarningError,
    );
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
