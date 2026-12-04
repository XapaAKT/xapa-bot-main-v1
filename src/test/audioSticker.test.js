import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { proto } from "baileys";
import audioStickerCommand from "../commands/member/audio-sticker.js";
import { InvalidParameterError } from "../errors/index.js";
import { createAudioStickerMessage } from "../services/audio-sticker.js";

describe("audio sticker encoder", () => {
  it("encodes the WhatsApp audio-sticker and nested audio fields", () => {
    const message = createAudioStickerMessage({
      mimetype: "audio/ogg; codecs=opus",
      fileSha256: Buffer.from("audio-hash"),
    });
    const encoded = proto.Message.encode(message).finish();
    const decoded = proto.Message.decode(encoded);

    assert.equal(
      decoded.audioStickerMessage.message.stickerMessage.audioMessage.mimetype,
      "audio/ogg; codecs=opus",
    );
    assert.deepEqual(
      decoded.audioStickerMessage.message.stickerMessage.audioMessage.fileSha256,
      Buffer.from("audio-hash"),
    );
  });

  it("preserves the selected sticker media when attaching audio", () => {
    const message = createAudioStickerMessage(
      { mimetype: "audio/ogg; codecs=opus" },
      {
        mimetype: "image/webp",
        fileSha256: Buffer.from("sticker-hash"),
        width: 512,
        height: 512,
      },
    );
    const decoded = proto.Message.decode(proto.Message.encode(message).finish());

    assert.deepEqual(
      decoded.audioStickerMessage.message.stickerMessage.fileSha256,
      Buffer.from("sticker-hash"),
    );
    assert.equal(
      decoded.audioStickerMessage.message.stickerMessage.audioMessage.mimetype,
      "audio/ogg; codecs=opus",
    );
  });

  it("uses audio attached to the command or quoted by it", async () => {
    const audioMessage = {
      mimetype: "audio/ogg; codecs=opus",
      fileSha256: Buffer.from("audio-hash"),
    };
    const commandMessages = [
      { message: { audioMessage } },
      {
        message: {
          extendedTextMessage: {
            contextInfo: { quotedMessage: { audioMessage } },
          },
        },
      },
    ];

    for (const webMessage of commandMessages) {
      let relayedMessage;

      await audioStickerCommand.handle({
        remoteJid: "123@s.whatsapp.net",
        socket: {
          relayMessage: async (_remoteJid, message) => {
            relayedMessage = message;
          },
        },
        webMessage,
        sendWaitReact: async () => {},
        sendSuccessReact: async () => {},
      });

      const decoded = proto.Message.decode(
        proto.Message.encode(relayedMessage).finish(),
      );
      assert.deepEqual(
        decoded.audioStickerMessage.message.stickerMessage.audioMessage.fileSha256,
        audioMessage.fileSha256,
      );
    }
  });

  it("requires an audio message", async () => {
    await assert.rejects(
      audioStickerCommand.handle({ webMessage: { message: {} } }),
      InvalidParameterError,
    );
  });
});
