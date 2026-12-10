import fs from "node:fs";
import { PREFIX, OWNER_LID } from "../../config.js";

const SUGGESTIONS_FILE = "./database/suggestions.json";

function readSuggestions() {
  try {
    if (!fs.existsSync(SUGGESTIONS_FILE)) return [];
    const raw = fs.readFileSync(SUGGESTIONS_FILE, "utf8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSuggestions(list) {
  fs.writeFileSync(SUGGESTIONS_FILE, JSON.stringify(list, null, 2));
}

export default {
  name: "sugestao",
  description: "Envia uma sugestão para o dono do bot",
  commands: ["sugestao", "sug", "idea"],
  usage: `${PREFIX}sugestao <sua sugestão>`,

  handle: async ({
    fullArgs,
    sendReply,
    sendSuccessReact,
    userLid,
    remoteJid,
    socket,
    webMessage,
  }) => {
    try {
      const texto = (fullArgs || "").trim();

      if (!texto) {
        return sendReply(`
𖤐 ULQUIORRA-BOT · SUGESTÃO

Como usar:
▌${PREFIX}sugestao <sua sugestão>

Exemplo:
▌${PREFIX}sugestao cria um comando de clima
`);
      }

      const suggestions = readSuggestions();

      const name =
        webMessage?.pushName ||
        webMessage?.notifyName ||
        "desconhecido";

      const number = userLid
        ? String(userLid).replace(/@lid$/, "")
        : "unknown";

      const suggestion = {
        id: Date.now().toString(),
        from: userLid || "unknown",
        name,
        number,
        group: remoteJid,
        text: texto,
        createdAt: new Date().toISOString(),
        status: "pendente",
      };

      suggestions.push(suggestion);
      saveSuggestions(suggestions);

      await sendSuccessReact();

      await sendReply(`
𖤐 Sugestão registrada. Ela já está na fila do dono.
`);

      if (OWNER_LID) {
        try {
          await socket.sendMessage(OWNER_LID, {
            text: `
𖤐 ULQUIORRA-BOT · NOVA SUGESTÃO

Usuário: ${name}
Número: ${number}
Ideia: ${texto}
Data: ${new Date().toLocaleString("pt-BR")}
Status: pendente
            `.trim(),
          });
        } catch {
          // se falhar, a sugestão já ficou salva
        }
      }
    } catch (err) {
      console.error(err);
      await sendReply("⚙ Não foi possível registrar a sugestão. Tente novamente.");
    }
  },
};