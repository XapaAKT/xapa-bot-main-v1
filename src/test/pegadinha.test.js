import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import pegadinhaCommand from "../commands/member/pegadinha.js";
import { WarningError } from "../errors/index.js";
import { extractDataFromMessage } from "../utils/index.js";

async function withPageUrl(value, callback) {
  const previousValue = process.env.PEGADINHA_URL;

  if (value === undefined) {
    delete process.env.PEGADINHA_URL;
  } else {
    process.env.PEGADINHA_URL = value;
  }

  try {
    await callback();
  } finally {
    if (previousValue === undefined) {
      delete process.env.PEGADINHA_URL;
    } else {
      process.env.PEGADINHA_URL = previousValue;
    }
  }
}

test("sends the first of exactly two native WhatsApp prompts", async () => {
  await withPageUrl(undefined, async () => {
    const messages = [];

    await pegadinhaCommand.handle({
      args: [],
      commandName: "pegadinha",
      remoteJid: "test@s.whatsapp.net",
      socket: {
        sendMessage: async (jid, message) => messages.push({ jid, message }),
      },
    });

    assert.equal(messages.length, 1);
    assert.equal(messages[0].jid, "test@s.whatsapp.net");
    assert.match(messages[0].message.title, /— 1\/2$/);
    assert.equal(messages[0].message.text, "tenta sair agora kjk");
    assert.equal(
      messages[0].message.sections[0].rows[0].rowId,
      "¡pegadinha-passo-2",
    );
  });
});

test("the first selection dispatches the second prompt", async () => {
  const messages = [];

  await pegadinhaCommand.handle({
    commandName: "pegadinhapasso2",
    remoteJid: "test@s.whatsapp.net",
    socket: {
      sendMessage: async (jid, message) => messages.push({ jid, message }),
    },
  });

  assert.equal(messages.length, 1);
  assert.match(messages[0].message.title, /— 2\/2$/);
  assert.match(messages[0].message.text, /JavaScript by/);
  assert.equal(
    messages[0].message.sections[0].rows[0].rowId,
    "¡pegadinha-fim",
  );
});

test("the second selection ends the interaction", async () => {
  const replies = [];

  await pegadinhaCommand.handle({
    commandName: "pegadinhafim",
    sendReply: async (text) => replies.push(text),
  });

  assert.deepEqual(replies, [
    "CAIU NA PEGADINHA 😂\n\nVocê pode fechar esta conversa quando quiser.",
  ]);
});

test("list selections map to the next registered command", () => {
  const parsed = extractDataFromMessage({
    key: { remoteJid: "test@s.whatsapp.net" },
    message: {
      listResponseMessage: {
        singleSelectReply: { selectedRowId: "¡pegadinha-passo-2" },
      },
    },
  });

  assert.equal(parsed.commandName, "pegadinhapasso2");
});

test("sends the HTML file only when explicitly requested", async () => {
  await withPageUrl(undefined, async () => {
    const replies = [];
    const documents = [];

    await pegadinhaCommand.handle({
      args: ["--arquivo"],
      sendReply: async (text) => replies.push(text),
      sendDocumentFromFile: async (...args) => documents.push(args),
    });

    assert.deepEqual(replies, ["Abre o arquivo no navegador para ver a pegadinha 👇"]);
    assert.equal(documents.length, 1);
    assert.equal(documents[0][1], "text/html");
    assert.equal(documents[0][2], "pegadinha.html");
    assert.match(documents[0][0], /assets[\\/]pages[\\/]pegadinha\.html$/);
  });
});

test("uses a configured HTTPS link only when requested", async () => {
  await withPageUrl("https://example.com/pegadinha", async () => {
    const replies = [];
    const documents = [];

    await pegadinhaCommand.handle({
      args: ["--link"],
      commandName: "pegadinha",
      sendReply: async (text) => replies.push(text),
      sendDocumentFromFile: async (...args) => documents.push(args),
      socket: { sendMessage: async () => assert.fail() },
    });

    assert.deepEqual(replies, ["Clica aqui pra ver 👇\nhttps://example.com/pegadinha"]);
    assert.equal(documents.length, 0);
  });
});

test("requires a configured HTTPS URL when --link is requested", async () => {
  await withPageUrl("http://example.com/pegadinha", async () => {
    await assert.rejects(
      pegadinhaCommand.handle({
        args: ["--link"],
        commandName: "pegadinha",
        sendReply: async () => assert.fail(),
        sendDocumentFromFile: async () => assert.fail(),
        socket: { sendMessage: async () => assert.fail() },
      }),
      WarningError,
    );
  });
});

test("HTML attachment contains exactly two alerts and then reveals the screen", async () => {
  const html = await readFile(
    new URL("../../assets/pages/pegadinha.html", import.meta.url),
    "utf8",
  );

  assert.equal((html.match(/window\.alert\(/g) || []).length, 2);
  assert.match(html, /tenta sair agora kjk/);
  assert.match(html, /JavaScript by ꧁༺/);
  assert.match(html, /CAIU NA PEGADINHA/);

  const firstAlert = html.indexOf("tenta sair agora kjk");
  const secondAlert = html.indexOf("JavaScript by ꧁༺");
  const revealMessage = html.indexOf("document.getElementById");

  assert.ok(firstAlert >= 0);
  assert.ok(secondAlert > firstAlert);
  assert.ok(revealMessage > secondAlert);
});
