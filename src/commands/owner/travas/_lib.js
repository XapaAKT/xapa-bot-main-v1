import { DangerError } from "../../../errors/index.js";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const jitter = (ms) => Math.floor(ms * (0.7 + Math.random() * 0.6));
export const novoId = () =>
  "TRAVA" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const jids = (n) =>
  Array.from(
    { length: n },
    () => "5511" + String(Math.floor(Math.random() * 9e8) + 1e8) + "@s.whatsapp.net"
  );

export const textoBomba = (n) => "a" + "\u0301".repeat(n);

export const THUMB = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a" +
    "HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAA" +
    "AAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64"
);

export function pegarSocket(ctx) {
  const sock =
    ctx.sock ??
    ctx.socket ??
    ctx.conn ??
    ctx.connection ??
    ctx.zap ??
    ctx.msg?.sock ??
    ctx.msg?.socket ??
    globalThis.sock ??
    globalThis.socket;

  if (!sock?.relayMessage) {
    throw new DangerError(
      "Socket não encontrado no contexto. Ajuste pegarSocket em _travaLib.js."
    );
  }
  return sock;
}

export function pegarJid(ctx) {
  const jid = ctx.remoteJid ?? ctx.msg?.key?.remoteJid;
  if (!jid) throw new DangerError("Não consegui identificar o chat.");
  return jid;
}

export function lerOpcoes(args) {
  const opts = {};
  const lista = args ?? [];
  for (let i = 0; i < lista.length; i++) {
    if (!lista[i]?.startsWith("--")) continue;
    const chave = lista[i].slice(2);
    const valor = lista[i + 1] && !lista[i + 1].startsWith("--") ? lista[++i] : "true";
    opts[chave] = valor;
  }
  return opts;
}

export function numero(opts, chave, padrao) {
  const v = Number(opts[chave]);
  return Number.isFinite(v) && v > 0 ? v : padrao;
}

export async function executarTrava(ctx, mod) {
  const sock = pegarSocket(ctx);
  const jid = pegarJid(ctx);
  const opts = lerOpcoes(ctx.args);
  const inicio = Date.now();
  await mod.run(sock, jid, opts, { parar: false });
  await ctx.sendReply(`*${mod.nome}* aplicada em ${Date.now() - inicio}ms.`);
}