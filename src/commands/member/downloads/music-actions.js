import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { scrapeLyrics } from "../../../services/music-lyrics.js";
import {
  removeScrapedFile,
  scrapeMusic,
  scrapeVideo,
} from "../../../scrapers/music-scraper.js";

const LIMITE_TRECHO = 3400;

function limparFlags(fullArgs) {
  const bruto = fullArgs || "";
  const limpa = /(?:^|\s)--(clean|censurada)(?=\s|$)/i.test(bruto);
  const forcada = /(?:^|\s)--explicit(?=\s|$)/i.test(bruto);
  const includeLink = /(?:^|\s)--link(?=\s|$)/i.test(bruto);

  return {
    query: bruto
      .replace(/(?:^|\s)--(clean|censurada|explicit|link)(?=\s|$)/gi, " ")
      .trim(),
    preferirLiberada: forcada ? true : !limpa,
    includeLink,
  };
}

function normalizarComando(commandName) {
  return String(commandName || "").replace(/[^a-z]/gi, "").toLowerCase();
}

function fatiar(letra) {
  const trechos = [];
  let atual = "";

  for (const linha of letra.split("\n")) {
    if ((atual + linha).length > LIMITE_TRECHO) {
      if (atual) trechos.push(atual);
      atual = linha;
    } else {
      atual += (atual ? "\n" : "") + linha;
    }
  }

  if (atual) trechos.push(atual);
  return trechos;
}

export default {
  name: "music-actions",
  description: "Ações dos botões de música.",
  commands: ["lyrics", "letra", "music-lyrics"],
  usage: `${PREFIX}play-audio nome da música [--clean] [--link]`,

  handle: async ({
    commandName,
    fullArgs,
    sendWaitReact,
    sendSuccessReact,
    sendErrorReact,
    sendErrorReply,
    sendAudioFromFile,
    sendVideoFromFile,
    sendReply,
  }) => {
    const { query, preferirLiberada, includeLink } = limparFlags(fullArgs);
    const acao = normalizarComando(commandName);
    let scrapedFile;

    if (!query) {
      throw new InvalidParameterError(
        `Use ${PREFIX}play-audio nome da música [--clean] [--link].`,
      );
    }

    await sendWaitReact();

    try {
      if (acao === "musicaudio") {
        scrapedFile = await scrapeMusic(query, { preferirLiberada });
        await sendAudioFromFile(scrapedFile.filePath, false);
        if (includeLink) {
          await sendReply(`🔗 Link da música: ${scrapedFile.url}`);
        }
      } else if (acao === "musicvideo") {
        scrapedFile = await scrapeVideo(query, { preferirLiberada });
        await sendVideoFromFile(scrapedFile.filePath, scrapedFile.title);
      } else {
        const resultado = await scrapeLyrics(query, { preferirLiberada });
        const trechos = fatiar(resultado.lyrics);
        const marca = resultado.explicit ? "🔞 versão liberada" : "🩸 versão limpa";

        for (const [indice, trecho] of trechos.entries()) {
          const cabecalho =
            indice === 0
              ? `📝 *${resultado.title}*\n👤 ${resultado.artist}\n${marca} · fonte: ${resultado.source}\n\n`
              : `📝 *${resultado.title}* (${indice + 1}/${trechos.length})\n\n`;
          await sendReply(`${cabecalho}${trecho}`);
        }
      }

      await sendSuccessReact();
    } catch (error) {
      console.error("[MUSIC ACTION ERROR]", error);
      await sendErrorReact();
      await sendErrorReply(`❌ Não consegui concluir o pedido.\n\n${error.message}`);
    } finally {
      if (scrapedFile?.filePath) {
        await removeScrapedFile(scrapedFile.filePath);
      }
    }
  },
};