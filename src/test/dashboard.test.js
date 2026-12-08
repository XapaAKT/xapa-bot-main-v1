import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { describe, it } from "node:test";
import {
  createDashboardApp,
  isPrivateNetworkAddress,
  setDashboardSocket,
} from "../services/dashboard.js";
import {
  clearRememberedParticipantNames,
  rememberParticipantName,
} from "../utils/participantNames.js";

describe("management dashboard", () => {
  it("allows private network addresses and rejects public addresses", () => {
    assert.equal(isPrivateNetworkAddress("127.0.0.1"), true);
    assert.equal(isPrivateNetworkAddress("::ffff:192.168.1.10"), true);
    assert.equal(isPrivateNetworkAddress("10.0.0.8"), true);
    assert.equal(isPrivateNetworkAddress("100.100.10.1"), true);
    assert.equal(isPrivateNetworkAddress("172.31.4.2"), true);
    assert.equal(isPrivateNetworkAddress("8.8.8.8"), false);
    assert.equal(isPrivateNetworkAddress("172.32.0.1"), false);
    assert.equal(isPrivateNetworkAddress(""), false);
  });

  it("requires a password before returning dashboard data", async () => {
    const app = createDashboardApp({ password: "a-secure-test-password" });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    try {
      const address = server.address();
      const url = `http://127.0.0.1:${address.port}`;
      const unauthorized = await fetch(`${url}/api/status`, {
        headers: { Connection: "close" },
      });
      assert.equal(unauthorized.status, 401);

      const missingOrigin = await fetch(`${url}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Connection: "close" },
        body: JSON.stringify({ password: "a-secure-test-password" }),
      });
      assert.equal(missingOrigin.status, 403);

      const login = await fetch(`${url}/api/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({ password: "a-secure-test-password" }),
      });
      assert.equal(login.status, 200);
      const cookie = login.headers.get("set-cookie").split(";")[0];

      const status = await fetch(`${url}/api/status`, {
        headers: { Cookie: cookie, Connection: "close" },
      });
      assert.equal(status.status, 200);
      assert.deepEqual(await status.json(), {
        connected: false,
        state: "connecting",
      });

      const page = await fetch(url, { headers: { Connection: "close" } });
      assert.equal(page.status, 200);
      const pageHtml = await page.text();
      assert.match(pageHtml, /ULQUIORRA-BOT/);
      assert.doesNotMatch(pageHtml, /XIC[ -]BOT/i);
      for (const section of [
        "Dashboard",
        "Grupos conectados",
        "Gerenciamento de grupos",
        "Antilink",
        "Antispam",
        "Antiflood",
        "Moderação",
        "Boas-vindas",
        "Despedidas",
        "Comandos",
        "Respostas automáticas",
        "Sistema de advertências",
        "Usuários e permissões",
        "Logs e atividades",
        "Configurações",
      ]) {
        assert.ok(pageHtml.includes(section), `Missing navigation section: ${section}`);
      }

      const commandResponse = await fetch(`${url}/api/commands`, {
        headers: { Cookie: cookie, Connection: "close" },
      });
      assert.equal(commandResponse.status, 200);
      const { commands } = await commandResponse.json();
      assert.ok(commands.some((command) => command.name === "welcome"));
      assert.ok(commands.some((command) => command.type === "owner"));
      assert.ok(commands.some((command) => command.type === "member"));
      assert.ok(commands.some((command) => command.name === "block-wpp"));
      assert.ok(commands.some((command) => command.name === "exec" && command.disabledReason));
      assert.ok(commands.every((command) => !("handle" in command) && !("definition" in command)));
    } finally {
      server.close();
      await once(server, "close");
    }
  });

  it("lists group members and leaves only groups explicitly selected", async () => {
    const firstGroup = "123456789-123456789@g.us";
    const secondGroup = "987654321-987654321@g.us";
    const rememberedLid = "5511888888888@lid";
    const mappedLid = "5511666666666@lid";
    const mappedPhone = "5511991111111@s.whatsapp.net";
    const unresolvedLid = "5511555555555@lid";
    const leftGroups = [];
    const socketEvents = new EventEmitter();
    clearRememberedParticipantNames();
    rememberParticipantName({
      key: { remoteJid: firstGroup, participant: rememberedLid },
      pushName: "Nome lembrado",
    }, { persist: false });
    const socket = {
      ev: socketEvents,
      groupFetchAllParticipating: async () => ({
        [firstGroup]: { subject: "Primeiro grupo" },
        [secondGroup]: { subject: "Segundo grupo" },
      }),
      groupMetadata: async () => ({
        participants: [
          { id: "5511999999999@s.whatsapp.net", name: "Membro", admin: null },
          { id: "5511777777777@lid", notify: "Nome nos participantes", admin: "admin" },
          { id: rememberedLid, admin: null },
          { id: mappedLid, name: mappedLid, notify: mappedLid, admin: null },
          { id: unresolvedLid, name: unresolvedLid, notify: unresolvedLid, admin: null },
        ],
      }),
      signalRepository: {
        lidMapping: {
          getPNForLID: async (lid) => lid === mappedLid ? mappedPhone : "",
        },
      },
      groupLeave: async (jid) => leftGroups.push(jid),
    };
    setDashboardSocket(socket);
    socketEvents.emit("contacts.upsert", [
      { id: mappedPhone, notify: "Nome resolvido pelo contato" },
    ]);
    socketEvents.emit("connection.update", { connection: "open" });

    const server = createDashboardApp({
      password: "a-secure-test-password",
    }).listen(0, "127.0.0.1");
    await once(server, "listening");

    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const login = await fetch(`${url}/api/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({ password: "a-secure-test-password" }),
      });
      const cookie = login.headers.get("set-cookie").split(";")[0];

      const participants = await fetch(
        `${url}/api/participants?groupJid=${encodeURIComponent(firstGroup)}`,
        { headers: { Cookie: cookie, Connection: "close" } },
      );
      assert.equal(participants.status, 200);
      const listedParticipants = (await participants.json()).participants;
      assert.deepEqual(listedParticipants.map(({ name, lid }) => [name, lid]), [
        ["Membro", ""],
        ["Nome nos participantes", "5511777777777@lid"],
        ["Nome lembrado", rememberedLid],
        ["Nome resolvido pelo contato", mappedLid],
        ["Nome não identificado", unresolvedLid],
      ]);

      const avatar = await fetch(
        `${url}/api/groups/avatar?groupJid=${encodeURIComponent(firstGroup)}`,
        { headers: { Cookie: cookie, Connection: "close" } },
      );
      assert.equal(avatar.status, 501);

      const unconfirmedCommand = await fetch(`${url}/api/commands/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({
          groupJid: firstGroup,
          commandId: "admin:limpar-chat",
        }),
      });
      assert.equal(unconfirmedCommand.status, 400);

      const unconfirmed = await fetch(`${url}/api/groups/leave`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({ groupJids: [firstGroup], confirmed: false }),
      });
      assert.equal(unconfirmed.status, 400);
      assert.deepEqual(leftGroups, []);

      const rejected = await fetch(`${url}/api/groups/leave`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({
          groupJids: [firstGroup, "111111111-111111111@g.us"],
          confirmed: true,
        }),
      });
      assert.equal(rejected.status, 404);
      assert.deepEqual(leftGroups, []);

      const leave = await fetch(`${url}/api/groups/leave`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          Origin: url,
          Connection: "close",
        },
        body: JSON.stringify({ groupJids: [firstGroup], confirmed: true }),
      });
      assert.equal(leave.status, 200);
      assert.deepEqual(leftGroups, [firstGroup]);
    } finally {
      server.close();
      await once(server, "close");
      setDashboardSocket(null);
      clearRememberedParticipantNames();
    }
  });
});
