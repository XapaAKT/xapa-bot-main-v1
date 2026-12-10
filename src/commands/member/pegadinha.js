import fs from "node:fs";
import path from "node:path";

import { ASSETS_DIR, BOT_NAME, PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";

const PAGINA = path.join(ASSETS_DIR, "pages", "pegadinha.html");

function getHostedPageUrl() {
  const configuredUrl = process.env.PEGADINHA_URL?.trim();

  if (!configuredUrl) return null;

  let pageUrl;

  try {
    pageUrl = new URL(configuredUrl);
  } catch {
    return null;
  }

  if (
    pageUrl.protocol !== "https:" ||
    !pageUrl.hostname ||
    pageUrl.username ||
    pageUrl.password
  ) {
    return null;
  }

  return pageUrl.href;
}

export default {
  name: "pegadinha",
  description: "Abre uma interação nativa da pegadinha do ULQUIORRA-BOT.",
  commands: ["pegadinha", "pegadinha-passo-2", "pegadinha-fim"],
  usage: `!pegadinha (ou ${PREFIX}pegadinha) [--arquivo | --link]`,
  noPrefix: true,

  handle: async ({ args, commandName, remoteJid, sendReply, sendDocumentFromFile, socket }) => {
    if (commandName === "pegadinhapasso2") {
      await socket.sendMessage(remoteJid, {
        text: `JavaScript by ${BOT_NAME} 😂🔥`,
        title: `${BOT_NAME} — 2/2`,
        footer: "Último passo • pode parar quando quiser",
        buttonText: "Abrir opções",
        sections: [
          {
            title: "Final",
            rows: [
              {
                title: "OK",
                description: "Concluir a pegadinha",
                rowId: `${PREFIX}pegadinha-fim`,
              },
            ],
          },
        ],
      });
      return;
    }

    if (commandName === "pegadinhafim") {
      await sendReply(
        "CAIU NA PEGADINHA 😂\n\nVocê pode fechar esta conversa quando quiser.",
      );
      return;
    }

    const querLink = args?.includes("--link");
    const querArquivo = args?.includes("--arquivo");
    const pageUrl = getHostedPageUrl();
    const temArquivo = fs.existsSync(PAGINA);

    if (querLink) {
      if (!pageUrl) {
        throw new WarningError(
          "Nenhuma PEGADINHA_URL HTTPS válida está configurada para enviar o link.",
        );
      }
      await sendReply(`Clica aqui pra ver 👇\n${pageUrl}`);
      return;
    }

    if (querArquivo) {
      if (!temArquivo) {
        throw new WarningError(
          "Arquivo assets/pages/pegadinha.html não encontrado.",
        );
      }
      await sendReply("Abre o arquivo no navegador para ver a pegadinha 👇");
      await sendDocumentFromFile(PAGINA, "text/html", "pegadinha.html");
      return;
    }

    await socket.sendMessage(remoteJid, {
      text: "tenta sair agora kjk",
      title: `${BOT_NAME} — 1/2`,
      footer: "Passo 1 de 2 • pode parar quando quiser",
      buttonText: "Abrir opções",
      sections: [
        {
          title: "Pegadinha",
          rows: [
            {
              title: "OK",
              description: "Continuar para o passo 2 de 2",
              rowId: `${PREFIX}pegadinha-passo-2`,
            },
          ],
        },
      ],
    });
  },
};
