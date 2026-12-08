import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { BOT_EMOJI, BOT_NAME, PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { processAnimatedGifToSticker } from "../../services/sticker.js";
import { getRandomName } from "../../utils/index.js";
import {
  createTextCanvas,
  parseTextCanvasArgs,
} from "../../utils/textCanvas.js";

const execFileAsync = promisify(execFile);

/* ══════════════════════════════════════════════════════════════════════
   VELOCIDADE — mexa só neste bloco
   ──────────────────────────────────────────────────────────────────────
   SEGUNDOS_POR_QUADRO .... quanto cada passo fica na tela.
       0.18 = rápido   0.32 = padrão   0.55 = bem devagar   0.80 = sonolento

   SEGUNDOS_PARADA ........ quanto o texto final fica parado antes do loop.
       1.2 = padrão. Aumente para dar tempo de ler.

   MAX_QUADROS ............ teto de quadros da animação.
   SEGUNDOS_MAXIMOS ....... teto de duração total; o teto de quadros é
                            reduzido sozinho se a velocidade for baixa.
   ══════════════════════════════════════════════════════════════════════ */
const SEGUNDOS_POR_QUADRO = 0.32;
const SEGUNDOS_PARADA = 1.2;
const MAX_QUADROS = 35;
const SEGUNDOS_MAXIMOS = 9;

/* Divide em unidades de animação: letra para texto curto, palavra para frase. */
function unidadesDeAnimacao(texto) {
  const palavras = texto.split(/\s+/).filter(Boolean);

  if (palavras.length <= 2) {
    return { unidades: [...texto], juntar: "" };
  }

  return { unidades: palavras, juntar: " " };
}

/* Corta a sequência em quadros acumulativos respeitando o teto. */
function acumular(unidades, maximo) {
  if (unidades.length <= maximo) {
    return unidades.map((_, indice) => unidades.slice(0, indice + 1));
  }

  const passo = Math.ceil(unidades.length / maximo);
  const quadros = [];

  for (let corte = passo; corte < unidades.length; corte += passo) {
    quadros.push(unidades.slice(0, corte));
  }

  quadros.push(unidades);
  return quadros;
}

export default {
  name: "bratvid",
  description: "Gera localmente uma figurinha animada no estilo brat.",
  commands: ["bratvid", "abrat", "btv"],
  usage: `${PREFIX}bratvid texto | ${PREFIX}bratvid texto fundo #ffcc00`,

  handle: async ({
    sendWaitReact,
    fullArgs,
    sendStickerFromFile,
    sendSuccessReact,
    webMessage,
    userLid,
  }) => {
    if (!fullArgs?.trim()) {
      throw new InvalidParameterError(
        "Informe o texto que será transformado em figurinha animada.",
      );
    }

    await sendWaitReact();

    const pasta = path.resolve(
      TEMP_DIR,
      getRandomName("frames").replace(/\./g, "-"),
    );
    let gifPath = null;
    let finalStickerPath = null;

    try {
      const { text, background } = parseTextCanvasArgs(
        fullArgs.trim().split(/\s+/),
      );

      const { unidades, juntar } = unidadesDeAnimacao(text);

      const tetoQuadros = Math.max(
        1,
        Math.min(MAX_QUADROS, Math.floor(SEGUNDOS_MAXIMOS / SEGUNDOS_POR_QUADRO)),
      );
      const quadros = acumular(unidades, tetoQuadros);
      const quadrosParada = Math.max(
        1,
        Math.round(SEGUNDOS_PARADA / SEGUNDOS_POR_QUADRO),
      );

      await fs.promises.mkdir(pasta, { recursive: true });

      for (const [indice, recorte] of quadros.entries()) {
        const conteudo = recorte.join(juntar);
        const numero = String(indice + 1).padStart(3, "0");

        await fs.promises.writeFile(
          path.join(pasta, `frame-${numero}.png`),
          await createTextCanvas(conteudo, { background, bratStyle: true }),
        );
      }

      // Repete o último quadro para o texto final ficar legível antes do loop.
      const ultimo = String(quadros.length).padStart(3, "0");
      for (let extra = 1; extra <= quadrosParada; extra++) {
        await fs.promises.copyFile(
          path.join(pasta, `frame-${ultimo}.png`),
          path.join(pasta, `frame-${String(quadros.length + extra).padStart(3, "0")}.png`),
        );
      }

      gifPath = path.resolve(TEMP_DIR, getRandomName("gif"));

      await execFileAsync("ffmpeg", [
        "-y",
        "-framerate",
        String(Number((1 / SEGUNDOS_POR_QUADRO).toFixed(3))),
        "-start_number",
        "1",
        "-i",
        path.join(pasta, "frame-%03d.png"),
        "-vf",
        "scale=350:350:force_original_aspect_ratio=decrease," +
          "pad=350:350:(ow-iw)/2:(oh-ih)/2," +
          "split[a][b];[a]palettegen=stats_mode=diff[p];" +
          "[b][p]paletteuse=dither=bayer:bayer_scale=3",
        "-loop",
        "0",
        gifPath,
      ]);

      const username =
        webMessage?.pushName ||
        webMessage?.notifyName ||
        userLid?.replace(/@lid$/, "") ||
        "usuário";

      finalStickerPath = await processAnimatedGifToSticker(gifPath, {
        username,
        botName: `${BOT_EMOJI} ${BOT_NAME}`,
      });

      await sendSuccessReact();
      await sendStickerFromFile(finalStickerPath);
    } finally {
      await fs.promises.rm(pasta, { recursive: true, force: true }).catch(() => {});
      if (gifPath && fs.existsSync(gifPath)) fs.unlinkSync(gifPath);
      if (finalStickerPath && fs.existsSync(finalStickerPath)) {
        fs.unlinkSync(finalStickerPath);
      }
    }
  },
};