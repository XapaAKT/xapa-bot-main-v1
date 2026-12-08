import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import { readdir, readFile } from "node:fs/promises";
import { PREFIX } from "../../config.js";
import { errorLog } from "../../utils/logger.js";

const execFile = promisify(execFileCallback);

const BATTERY_STATUS = {
  1: "Estado desconhecido",
  2: "Carregando",
  3: "Na bateria",
  4: "Conectada, sem carregar",
  5: "Carga completa",
};

const JANELA_CPU = 600;

const barra = (percentual) => {
  const blocos = 12;
  const cheio = Math.max(0, Math.min(blocos, Math.round((percentual / 100) * blocos)));
  return `${"█".repeat(cheio)}${"░".repeat(blocos - cheio)} ${percentual.toFixed(0)}%`;
};

const formatDuration = (seconds) => {
  const total = Math.floor(seconds);
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);

  return [dias > 0 && `${dias}d`, horas > 0 && `${horas}h`, `${minutos}min`]
    .filter(Boolean)
    .join(" ");
};

const formatBytes = (bytes) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

async function seguro(fn, padrao = null) {
  try {
    return await fn();
  } catch (error) {
    errorLog(`[PC] ${error.message}`);
    return padrao;
  }
}

/* ── CPU ─────────────────────────────────────────────────────────────── */
async function usoCpu() {
  const instantaneo = () => os.cpus().map((cpu) => ({ ...cpu.times }));

  const antes = instantaneo();
  await new Promise((resolve) => setTimeout(resolve, JANELA_CPU));
  const depois = instantaneo();

  return depois.map((tempos, indice) => {
    const anterior = antes[indice];
    const totalAntes = Object.values(anterior).reduce((a, b) => a + b, 0);
    const totalDepois = Object.values(tempos).reduce((a, b) => a + b, 0);
    const deltaTotal = totalDepois - totalAntes;
    const deltaOcioso = tempos.idle - anterior.idle;

    return deltaTotal > 0 ? ((deltaTotal - deltaOcioso) / deltaTotal) * 100 : 0;
  });
}

/* ── MEMÓRIA ─────────────────────────────────────────────────────────── */
async function memoria() {
  const total = os.totalmem();
  const livre = os.freemem();

  let swapTotal = 0;
  let swapLivre = 0;

  if (process.platform === "linux") {
    const conteudo = await seguro(() => readFile("/proc/meminfo", "utf8"), "");
    swapTotal = Number(conteudo.match(/SwapTotal:\s+(\d+)/)?.[1] || 0) * 1024;
    swapLivre = Number(conteudo.match(/SwapFree:\s+(\d+)/)?.[1] || 0) * 1024;
  }

  return {
    total,
    usado: total - livre,
    swapTotal,
    swapUsado: Math.max(0, swapTotal - swapLivre),
  };
}

/* ── DISCO ───────────────────────────────────────────────────────────── */
async function disco() {
  if (process.platform === "win32") {
    const script =
      "Get-CimInstance Win32_LogicalDisk -Filter \"DriveType=3\" | " +
      "Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json -Compress";
    const { stdout } = await execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 6000, windowsHide: true },
    );

    const bruto = stdout.trim();
    if (!bruto) return [];

    const lista = JSON.parse(bruto);
    return (Array.isArray(lista) ? lista : [lista]).map((item) => ({
      ponto: item.DeviceID,
      total: Number(item.Size) || 0,
      usado: (Number(item.Size) || 0) - (Number(item.FreeSpace) || 0),
    }));
  }

  const { stdout } = await execFile("df", ["-kP", "/"], { timeout: 6000 });
  const linha = stdout.split("\n")[1];
  if (!linha) return [];

  const colunas = linha.split(/\s+/);
  const total = Number(colunas[1]) * 1024;
  const usado = Number(colunas[2]) * 1024;

  return [{ ponto: "/", total, usado }];
}

/* ── TEMPERATURA ─────────────────────────────────────────────────────── */
async function temperatura() {
  if (process.platform === "win32") {
    const script =
      "Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature " +
      "-ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty CurrentTemperature";
    const { stdout } = await execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 6000, windowsHide: true },
    );

    const decimos = Number(stdout.trim());
    return Number.isFinite(decimos) ? decimos / 10 - 273.15 : null;
  }

  if (process.platform !== "linux") return null;

  const zonas = await seguro(() => readdir("/sys/class/thermal"), []);
  const leituras = [];

  for (const zona of zonas.filter((nome) => nome.startsWith("thermal_zone"))) {
    const valor = await seguro(
      () => readFile(`/sys/class/thermal/${zona}/temp`, "utf8"),
      null,
    );
    const graus = Number(valor?.trim()) / 1000;
    if (Number.isFinite(graus) && graus > 0 && graus < 130) leituras.push(graus);
  }

  return leituras.length ? Math.max(...leituras) : null;
}

/* ── PROCESSOS ───────────────────────────────────────────────────────── */
async function processos() {
  if (process.platform === "win32") {
    const script =
      "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 " +
      "ProcessName,WorkingSet64 | ConvertTo-Json -Compress";
    const { stdout } = await execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 8000, windowsHide: true },
    );

    const bruto = stdout.trim();
    if (!bruto) return [];

    const lista = JSON.parse(bruto);
    return (Array.isArray(lista) ? lista : [lista]).map((item) => ({
      nome: item.ProcessName,
      memoria: Number(item.WorkingSet64) || 0,
    }));
  }

  const { stdout } = await execFile(
    "ps",
    ["-eo", "pid,comm,%cpu,%mem,rss", "--sort=-%cpu"],
    { timeout: 8000 },
  );

  return stdout
    .split("\n")
    .slice(1, 6)
    .map((linha) => linha.trim().split(/\s+/))
    .filter((colunas) => colunas.length >= 5)
    .map((colunas) => ({
      pid: colunas[0],
      nome: colunas[1],
      cpu: Number(colunas[2]),
      memoria: Number(colunas[4]) * 1024,
    }));
}

/* ── REDE ────────────────────────────────────────────────────────────── */
function interfaces() {
  const saida = [];

  for (const [nome, enderecos] of Object.entries(os.networkInterfaces())) {
    for (const endereco of enderecos || []) {
      if (endereco.family === "IPv4" && !endereco.internal) {
        saida.push(`${nome} → ${endereco.address}`);
      }
    }
  }

  return saida;
}

/* ── BATERIA ─────────────────────────────────────────────────────────── */
function formatBatteryStatus(status) {
  const normalizado = status.trim().toLowerCase();
  if (normalizado === "charging") return "Carregando";
  if (normalizado === "discharging") return "Na bateria";
  if (normalizado === "full" || normalizado === "charged") return "Carga completa";
  if (normalizado === "not charging") return "Conectada, sem carregar";
  return "Estado desconhecido";
}

async function getLinuxBattery() {
  const fontes = await seguro(() => readdir("/sys/class/power_supply"), []);

  for (const fonte of fontes) {
    const diretorio = `/sys/class/power_supply/${fonte}`;
    const tipo = await seguro(
      () => readFile(`${diretorio}/type`, "utf8").then((v) => v.trim()),
      null,
    );

    if (tipo !== "Battery") continue;

    const capacidade = Number(
      (await seguro(() => readFile(`${diretorio}/capacity`, "utf8"), ""))?.trim(),
    );
    const status = await seguro(
      () =>
        readFile(`${diretorio}/status`, "utf8").then((v) =>
          formatBatteryStatus(v.trim()),
        ),
      "Estado desconhecido",
    );

    if (Number.isFinite(capacidade)) return { available: true, capacity: capacidade, status };
  }

  return { available: false };
}

async function getWindowsBattery() {
  const script =
    "Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | " +
    "Select-Object -First 1 EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json -Compress";
  const { stdout } = await execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { timeout: 5000, windowsHide: true },
  );

  const saida = stdout.trim();
  if (!saida || saida === "null") return { available: false };

  const bateria = JSON.parse(saida);
  const capacidade = Number(bateria.EstimatedChargeRemaining);
  if (!Number.isFinite(capacidade)) return { available: false };

  return {
    available: true,
    capacity: capacidade,
    status: BATTERY_STATUS[bateria.BatteryStatus] || "Estado desconhecido",
  };
}

async function getMacBattery() {
  const { stdout } = await execFile("pmset", ["-g", "batt"], { timeout: 5000 });
  const capacidade = Number(stdout.match(/(\d+)%/)?.[1]);

  if (!Number.isFinite(capacidade)) return { available: false };

  const status = stdout.match(/;\s*(charging|discharging|charged|full)\b/i)?.[1];
  return {
    available: true,
    capacity: capacidade,
    status: status ? formatBatteryStatus(status) : "Estado desconhecido",
  };
}

async function getBattery() {
  if (process.platform === "win32") return getWindowsBattery();
  if (process.platform === "darwin") return getMacBattery();
  if (process.platform === "linux") return getLinuxBattery();
  return { available: false };
}

/* ── INTERNET ────────────────────────────────────────────────────────── */
async function checkInternet() {
  const inicio = performance.now();

  try {
    const resposta = await fetch("https://www.google.com/generate_204", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });

    if (!resposta.ok) return { status: `Sem confirmação (HTTP ${resposta.status})` };

    return { status: "Conectada", latency: Math.round(performance.now() - inicio) };
  } catch (error) {
    const status =
      error.name === "TimeoutError" || error.name === "AbortError"
        ? "Tempo limite excedido"
        : "Sem resposta ao teste HTTP";

    return { status };
  }
}

export default {
  name: "pc",
  description: "Mostra carga, memória, disco, temperatura, rede e processos do servidor do bot.",
  commands: ["pc", "status-pc"],
  usage: `${PREFIX}pc`,

  handle: async ({ sendReply, sendWaitReact }) => {
    await sendWaitReact();

    const [nucleos, ram, discos, graus, procs, internet, bateria] =
      await Promise.all([
        usoCpu(),
        memoria(),
        seguro(disco, []),
        seguro(temperatura, null),
        seguro(processos, []),
        checkInternet(),
        getBattery().catch(() => ({ available: false })),
      ]);

    const cpus = os.cpus();
    const mediaCpu = nucleos.length
      ? nucleos.reduce((a, b) => a + b, 0) / nucleos.length
      : 0;
    const porNucleo = nucleos.map((valor) => `${valor.toFixed(0)}%`).join(" · ");
    const usoRam = (ram.usado / ram.total) * 100;

    const linhasDisco = discos.map(
      (item) =>
        `💾 Disco ${item.ponto}: ${barra((item.usado / item.total) * 100)} — ` +
        `${formatBytes(item.usado)} / ${formatBytes(item.total)}`,
    );

    const linhasProc = procs.map(
      (item) =>
        `   ${item.pid ? `${item.pid} ` : ""}${item.nome} — ` +
        `${item.cpu !== undefined ? `${item.cpu}% CPU · ` : ""}${formatBytes(item.memoria)}`,
    );

    const linhaBateria = bateria.available
      ? `🔋 Bateria: ${barra(bateria.capacity)} — ${bateria.status}`
      : "🔋 Bateria: não detectada";

    const linhaSwap =
      ram.swapTotal > 0
        ? `🔄 Swap: ${barra((ram.swapUsado / ram.swapTotal) * 100)} — ${formatBytes(ram.swapUsado)} / ${formatBytes(ram.swapTotal)}`
        : "🔄 Swap: não configurado";

    const linhaTemp =
      graus === null ? "🌡️ Temperatura: indisponível" : `🌡️ Temperatura: ${graus.toFixed(1)}°C`;

    const linhaRede = interfaces().length
      ? `📡 Rede: ${interfaces().join(" | ")}`
      : "📡 Rede: sem interface externa";

    await sendReply(
      `🖥️ *STATUS DO PC / SERVIDOR*\n\n` +
        `🏷️ Host: ${os.hostname()} · ${os.userInfo().username}\n` +
        `💻 Sistema: ${os.type()} ${os.release()} (${os.arch()})\n` +
        `⚙️ CPU: ${cpus[0]?.model || "Não identificado"} (${cpus.length} núcleos)\n` +
        `🔥 Carga: ${barra(mediaCpu)}\n` +
        `   por núcleo: ${porNucleo}\n` +
        `📈 Load average: ${os.loadavg().map((v) => v.toFixed(2)).join(" · ")}\n\n` +
        `🧠 RAM: ${barra(usoRam)} — ${formatBytes(ram.usado)} / ${formatBytes(ram.total)}\n` +
        `${linhaSwap}\n` +
        `🤖 Memória do bot: ${formatBytes(process.memoryUsage().rss)}\n\n` +
        `${linhasDisco.join("\n") || "💾 Disco: indisponível"}\n` +
        `${linhaTemp}\n` +
        `${linhaBateria}\n\n` +
        `🌐 Internet: ${internet.status}` +
        `${internet.latency === undefined ? "" : ` (${internet.latency} ms)`}\n` +
        `${linhaRede}\n\n` +
        `⏱️ Sistema ligado há: ${formatDuration(os.uptime())}\n` +
        `⏳ Bot ligado há: ${formatDuration(process.uptime())}\n\n` +
        `🔝 Top processos por CPU/RAM:\n${linhasProc.join("\n") || "   indisponível"}\n\n` +
        `ℹ️ Latência é aproximada; carga de CPU medida em ${JANELA_CPU} ms.`,
    );
  },
};