import { delay } from "baileys";
import { PREFIX } from "../../config.js";
import { MeuSelo, SELOS, SeloMeta } from "../../utils/selo.js";
import { errorLog } from "../../utils/logger.js";

const SELOS_PADRAO = [
  { categoria: "padrão", selo: MeuSelo },
  { categoria: "padrão", selo: SeloMeta },
];

export default {
  name: "testar-selos",
  description: "Testa todos os selos enviando mensagens citadas.",
  commands: ["testar-selos", "testeselos", "selos"],
  usage: `${PREFIX}testar-selos`,

  handle: async ({ socket, remoteJid, sendReply }) => {
    const selos = [
      ...SELOS_PADRAO,
      ...Object.entries(SELOS).flatMap(([categoria, lista]) =>
        lista.map((selo) => ({ categoria, selo })),
      ),
    ];

    const falhas = [];
    let enviados = 0;

    await sendReply(`🧪 Iniciando o teste de ${selos.length} selos...`);

    for (const [index, item] of selos.entries()) {
      const { selo, categoria } = item;
      const nome = selo.message.contactMessage.displayName;
      const id = selo.key.id;

      try {
        await socket.sendMessage(
          remoteJid,
          {
            text: `🧪 Teste de selo ${index + 1}/${selos.length}: ${nome} (${categoria})`,
          },
          { quoted: selo },
        );
        enviados++;
      } catch (error) {
        const detalhe = error?.stack || error?.message || String(error);
        errorLog(`[TESTE SELOS] Falha no selo ${id}: ${detalhe}`);
        falhas.push(`${id} (${nome})`);
      }

      if (index < selos.length - 1) await delay(100);
    }

    const resumo =
      `✅ Teste concluído: ${enviados}/${selos.length} selos enviados.` +
      (falhas.length
        ? `\n❌ Falha ao enviar ${falhas.length}: ${falhas.join(", ")}`
        : "\nTodos foram enviados. Confira visualmente as mensagens citadas.");

    await sendReply(resumo);
  },
};