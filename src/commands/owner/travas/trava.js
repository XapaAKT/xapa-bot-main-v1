import { PREFIX } from "../../../config.js";
import { WarningError } from "../../../errors/index.js";
import { lerOpcoes, pegarJid, pegarSocket, sleep, novoId } from "../../../utils/travaLib.js";

const ARQUIVOS = [
  "peste", "covid", "sarampo", "ebola", "raiva", "tetano", "colera",
  "album", "cegueira", "cefaleia", "carrossel", "a2ui",
  "mudo", "sussurro", "exilio", "malaria", "gripe", "hepatite",
  "caxumba", "zika",
];

const carregados = [];
for (const nome of ARQUIVOS) {
  try {
    const mod = (await import(`./trava-${nome}.js`)).default;
    carregados.push(mod);
  } catch (e) {
    console.error(`[trava] falha ao carregar ${nome}: ${e?.message}`);
  }
}

const mapa = new Map(carregados.map((c) => [c.name, c]));
const ativos = new Map();

export default {
  name: "trava",
  description: "Catálogo de payloads de travamento, nomeados por doença.",
  commands: ["trava"],
  usage: `${PREFIX}trava peste --ticks 10`,

  handle: async (ctx) => {
    const { args, sendReply } = ctx;
    const sock = pegarSocket(ctx);
    const jid = pegarJid(ctx);
    const [sub, ...resto] = args ?? [];

    if (sub === "ping") {
      const inicio = Date.now();
      const id = novoId();
      await sock.relayMessage(jid, { conversation: `ping ${id}` }, { messageId: id });
      return sendReply(`relay ok em ${Date.now() - inicio}ms — se esta mensagem apareceu, o caminho de envio está vivo.`);
    }

    if (!sub || sub === "listar") {
      const linhas = carregados.map((c) => `${c.name.padEnd(10)} ${c.description}`);
      return sendReply(`*Catálogo de patógenos*\n\n${linhas.join("\n")}\n\nUse ${PREFIX}trava <nome>`);
    }

    if (sub === "parar") {
      const ctl = ativos.get(jid);
      if (!ctl) throw new WarningError("Nada rodando neste chat.");
      ctl.parar = true;
      ativos.delete(jid);
      return sendReply("Loop interrompido.");
    }

    const patogeno = mapa.get(sub);
    if (!patogeno) throw new WarningError(`Doença inexistente. Veja ${PREFIX}trava listar`);

    const opts = lerOpcoes(resto);

    if (opts.loop) {
      if (ativos.has(jid)) throw new WarningError("Já existe uma em andamento aqui.");
      const ctl = { parar: false };
      ativos.set(jid, ctl);
      const pausa = opts.loop === "true" ? 3000 : Number(opts.loop) || 3000;

      await sendReply(`Iniciando *${patogeno.name}* em loop a cada ${pausa}ms. ${PREFIX}trava parar encerra.`);

      (async () => {
        while (!ctl.parar) {
          try {
            await patogeno.handle({ ...ctx, args: [] });
          } catch (e) {
            console.error(`[trava:${patogeno.name}]`, e?.message);
          }
          await sleep(pausa);
        }
      })();
      return;
    }

    const inicio = Date.now();
    await patogeno.handle(ctx);
    await sendReply(`*${patogeno.name}* aplicada em ${Date.now() - inicio}ms.`);
  },
};