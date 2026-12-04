/**
 * Este script é responsável
 * por carregar os eventos
 * que serão escutados pelo
 * socket do WhatsApp.
 *
 * @author Xapa in Chains
 */
import { TIMEOUT_IN_MILLISECONDS_BY_EVENT } from "./config.js";
import { notifyJoinRequest } from "./events/group-join-request.js";
import { handlePppPollUpdate, handlePppPollVote } from "./events/ppp-poll.js";
import { onMessagesUpsert } from "./middlewares/onMesssagesUpsert.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { errorLog, infoLog, successLog, warningLog } from "./utils/logger.js";

export function load(socket) {
  const safeEventHandler = async (callback, data, eventName) => {
    try {
      await callback(data);
      return true;
    } catch (error) {
      if (badMacHandler.handleError(error, eventName)) {
        return false;
      }
      errorLog(`Erro ao processar evento ${eventName}: ${error.message}`);
      if (error.stack) {
        errorLog(`Stack trace: ${error.stack}`);
      }
      return false;
    }
  };

  socket.ev.on("messages.upsert", async (data) => {
    const messages = data.messages || [];

    if (!messages.length) {
      return;
    }

    for (const message of messages) {
      if (message?.message?.pollUpdateMessage) {
        await safeEventHandler(
          () => handlePppPollVote({ socket, message }),
          message,
          "ppp.poll-vote",
        );
      }
    }

    const startProcess = Date.now();
    setTimeout(async () => {
      const messageCount = messages.length;
      infoLog(
        `📥 Carregando ${messageCount} nova(s) mensagem(ns) do WhatsApp (tipo: ${data.type || "desconhecido"})...`,
      );

      const processed = await safeEventHandler(
        () =>
          onMessagesUpsert({
            socket,
            messages,
            startProcess,
          }),
        data,
        "messages.upsert"
      );

      if (processed) {
        successLog(
          `✅ Processamento das ${messageCount} mensagem(ns) recebido(s) concluído.`,
        );
      } else {
        warningLog(
          `⚠️ O processamento das ${messageCount} mensagem(ns) terminou com erro.`,
        );
      }
    }, TIMEOUT_IN_MILLISECONDS_BY_EVENT);
  });

  socket.ev.on("messaging-history.set", (data) => {
    const messageCount = data.messages?.length || 0;
    infoLog(
      `📚 Sincronização do histórico recebida: ${messageCount} mensagem(ns)${
        data.isLatest ? " (histórico atualizado)" : ""
      }.`,
    );
  });

  socket.ev.on("messages.update", async (updates) => {
    for (const update of updates || []) {
      await safeEventHandler(
        () => handlePppPollUpdate({ socket, update }),
        update,
        "ppp.poll-update",
      );
    }
  });

  socket.ev.on("call", async (calls) => {
    await safeEventHandler(async () => {
      for (const call of calls || []) {
        if (call?.status === "offer" && typeof socket.rejectCall === "function") {
          await socket.rejectCall(call.id, call.from);
          errorLog(`Chamada recusada automaticamente: ${call.from}`);
        }
      }
    }, calls, "call.auto-reject");
  });

  socket.ev.on("group.join-request", async (data) => {
    await safeEventHandler(
      () => notifyJoinRequest({ socket, data }),
      data,
      "group.join-request",
    );
  });

  process.on("uncaughtException", (error) => {
    if (badMacHandler.handleError(error, "uncaughtException")) {
      return;
    }
    errorLog(`Erro não capturado: ${error.message}`);
  });

  process.on("unhandledRejection", (reason) => {
    if (badMacHandler.handleError(reason, "unhandledRejection")) {
      return;
    }
    errorLog(`Promessa rejeitada não tratada: ${reason}`);
  });
}
