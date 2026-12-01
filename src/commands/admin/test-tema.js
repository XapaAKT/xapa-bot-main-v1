import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  CHAT_THEME_SCHEME_IDS,
  formatThemeAck,
  getThemeImageSource,
  preparePhotoThemeSetting,
  sendChatTheme,
} from "../../utils/chatTheme.js";

export const THEME_SCHEMES = CHAT_THEME_SCHEME_IDS.filter(
  (scheme) => scheme !== "Default" && !scheme.includes("@"),
).slice(0, 10);

const INTERVAL_MS = 10_000;
const ACK_TIMEOUT_MS = 4000;
const SOLID_COLOR_SETTING = {
  solidColor: {
    colorLight: "#FF6B6B",
    colorDark: "#7F1D1D",
    isDoodleEnabled: true,
  },
};

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function normalizeError(error) {
  const message = String(error?.message || error || "Erro desconhecido")
    .replace(/([?&](?:auth|token)=)[^&\s]+/gi, "$1[redigido]")
    .replace(/\s+/g, " ")
    .slice(0, 240);
  const statusCode = error?.output?.statusCode || error?.statusCode;

  return {
    status: "ERROR",
    name: error?.name || "Error",
    ...(statusCode ? { statusCode } : {}),
    message,
  };
}

async function attemptTheme({
  socket,
  remoteJid,
  label,
  setting,
  send,
  now,
}) {
  const started = now();

  try {
    const result = await send(
      socket,
      remoteJid,
      setting,
      ACK_TIMEOUT_MS,
    );
    return {
      label,
      startedAt: new Date(started).toISOString(),
      durationMs: now() - started,
      result,
    };
  } catch (error) {
    return {
      label,
      startedAt: new Date(started).toISOString(),
      durationMs: now() - started,
      result: normalizeError(error),
    };
  }
}

export async function runThemeTestSuite({
  socket,
  remoteJid,
  photoSetting,
  photoError,
  photoPreparationMs,
  photoPreparationAt,
  send = sendChatTheme,
  waitBetweenTests = wait,
  now = Date.now,
}) {
  const results = [];
  let hasAttempted = false;

  if (photoError) {
    results.push({
      label: "Preparar foto selecionada",
      startedAt: photoPreparationAt || new Date(now()).toISOString(),
      durationMs: photoPreparationMs || 0,
      result: normalizeError(photoError),
    });
  }

  const run = async (label, setting) => {
    if (hasAttempted) {
      await waitBetweenTests(INTERVAL_MS);
    }
    hasAttempted = true;
    results.push(
      await attemptTheme({
        socket,
        remoteJid,
        label,
        setting,
        send,
        now,
      }),
    );
  };

  for (const [index, colorSchemeId] of THEME_SCHEMES.entries()) {
    await run(
      `Esquema ${index + 1}/${THEME_SCHEMES.length}: ${colorSchemeId}`,
      { colorSchemeId },
    );
  }

  await run("Fundo sólido de teste", SOLID_COLOR_SETTING);
  await run("Limpar tema", { clearTheme: true });

  if (photoSetting) {
    await run("Fundo com foto selecionada", photoSetting);
  } else {
    if (!photoError) {
      results.push({
        label: "Fundo com foto selecionada",
        startedAt: new Date(now()).toISOString(),
        durationMs: 0,
        result: {
          status: "SKIPPED",
          message: "responda a uma foto para executar este teste",
        },
      });
    }

    await run(`Cor final: ${THEME_SCHEMES.at(-1)}`, {
      colorSchemeId: THEME_SCHEMES.at(-1),
    });
  }

  return results;
}

function formatResult(result) {
  if (result.status === "ACK_RECEIVED") {
    const ackClass = result.attrs?.class || result.attrs?.type || "ack";
    return `ACK recebido (classe=${ackClass}; ID=${result.messageId || "indisponível"}); aplicação visual não confirmada`;
  }

  if (result.status === "REJECTED") {
    return `REJEITADO (erro=${result.attrs?.error || "desconhecido"}; ID=${result.messageId || "indisponível"})`;
  }

  if (result.status === "ERROR") {
    const statusCode = result.statusCode
      ? `; código=${result.statusCode}`
      : "";
    return `${result.name || "Erro"}${statusCode}: ${result.message}`;
  }

  if (result.status === "SKIPPED") {
    return `PULADO: ${result.message}`;
  }

  return `${formatThemeAck(result)}${result.messageId ? ` (ID=${result.messageId})` : ""}`;
}

export function formatThemeTestReport(results) {
  const acknowledged = results.filter(
    ({ result }) => result.status === "ACK_RECEIVED",
  );
  const themeAttempts = results.filter(
    ({ label, result }) =>
      label !== "Preparar foto selecionada" && result.status !== "SKIPPED",
  );
  const unsuccessfulAttempts = themeAttempts.filter(({ result }) =>
    ["ERROR", "REJECTED", "TIMEOUT", "NO_SOCKET"].includes(result.status),
  );
  const photoPreparationErrors = results.filter(
    ({ label, result }) =>
      label === "Preparar foto selecionada" && result.status === "ERROR",
  );
  const skipped = results.filter(({ result }) => result.status === "SKIPPED");
  const details = results
    .map(
      ({ label, startedAt, durationMs, result }, index) =>
        `${String(index + 1).padStart(2, "0")}. ${label}\n   ${result.status} | ${startedAt} | ${durationMs} ms\n   ${formatResult(result)}`,
    )
    .join("\n");

  return [
    "🧪 Relatório do diagnóstico de temas",
    `Envios com ACK: ${acknowledged.length}/${themeAttempts.length} tentativas`,
    `Envios falhos/sem confirmação: ${unsuccessfulAttempts.length}`,
    `Erros ao preparar foto: ${photoPreparationErrors.length}`,
    `Testes pulados: ${skipped.length}`,
    "",
    details,
    "",
    "O ACK confirma recebimento do pedido pelo WhatsApp, não que os dispositivos exibiram o tema.",
  ].join("\n");
}

export default {
  name: "test-tema",
  description:
    "Testa até 10 esquemas de cor, fundos e registra o resultado de cada tentativa.",
  commands: ["test-tema"],
  usage: `${PREFIX}test-tema all (pausa de 10 s; responda a uma foto para testar o fundo)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    isGroup,
    remoteJid,
    socket,
    webMessage,
    sendReply,
  }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só pode ser usado em grupos.");
    }
    if (fullArgs?.trim().toLowerCase() !== "all") {
      throw new InvalidParameterError(
        `Use ${PREFIX}test-tema all. A execução testa até 10 esquemas com pausa de 10 s; responda a uma foto para incluir o fundo personalizado.`,
      );
    }

    await sendReply(
      `🧪 Iniciando o diagnóstico: ${THEME_SCHEMES.length} esquemas de cor, fundo sólido e limpeza, com pausa de 10 s entre envios. Responda a uma foto para testar o fundo personalizado. O grupo será alterado por cerca de 2 minutos ou mais e terminará com a foto selecionada ou, sem foto, em ${THEME_SCHEMES.at(-1)}. ACK não confirma exibição visual.`,
    );

    const imageSource = getThemeImageSource(webMessage, [
      socket.user?.id,
      socket.user?.lid,
    ]);
    let photoSetting;
    let photoError;
    let photoPreparationMs = 0;
    let photoPreparationAt;

    if (imageSource) {
      const started = Date.now();
      photoPreparationAt = new Date(started).toISOString();
      try {
        photoSetting = await preparePhotoThemeSetting({
          socket,
          imageSource,
        });
      } catch (error) {
        photoError = error;
      } finally {
        photoPreparationMs = Date.now() - started;
      }
    }

    const results = await runThemeTestSuite({
      socket,
      remoteJid,
      photoSetting,
      photoError,
      photoPreparationMs,
      photoPreparationAt,
    });

    await sendReply(formatThemeTestReport(results));
  },
};
