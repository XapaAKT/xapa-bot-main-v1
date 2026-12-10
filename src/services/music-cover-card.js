import sharp from "sharp";

const CANVAS_SIZE = 1200;
const COVER_SIZE = 650;

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(value, maxLength, maxLines) {
  const words = String(value).trim().split(/\s+/).filter(Boolean);
  const lines = [];

  for (const word of words) {
    const currentLine = lines.at(-1);
    if (currentLine && `${currentLine} ${word}`.length <= maxLength) {
      lines[lines.length - 1] = `${currentLine} ${word}`;
    } else if (lines.length < maxLines) {
      lines.push(word.slice(0, maxLength));
    }
  }

  if (!lines.length) return ["Faixa de teste"];
  if (words.join(" ").length > lines.join(" ").length) {
    const lastLine = lines.length - 1;
    lines[lastLine] = `${lines[lastLine].slice(0, maxLength - 1)}…`;
  }

  return lines;
}

export async function renderMusicCoverCard({
  imageBuffer,
  title,
  artist,
}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new TypeError("A imagem da capa deve ser um buffer não vazio.");
  }

  const titleLines = wrapText(title, 28, 2).map(escapeXml);
  const safeArtist = escapeXml(String(artist || "Artista convidado").slice(0, 60));
  const titleText = titleLines
    .map(
      (line, index) =>
        `<text x="88" y="${914 + index * 64}" class="title">${line}</text>`,
    )
    .join("");
  const waveform = Array.from({ length: 34 }, (_, index) => {
    const height = 12 + ((index * 19 + 11) % 42);
    return `<rect x="${88 + index * 30}" y="${1080 - height / 2}" width="8" height="${height}" rx="4" fill="#9fffd5" opacity="${index % 4 === 0 ? 1 : 0.55}"/>`;
  }).join("");
  const overlay = Buffer.from(`
    <svg width="${CANVAS_SIZE}" height="${CANVAS_SIZE}" viewBox="0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#08101a" stop-opacity=".38"/>
          <stop offset=".58" stop-color="#08101a" stop-opacity=".22"/>
          <stop offset="1" stop-color="#08101a" stop-opacity=".98"/>
        </linearGradient>
        <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#9fffd5"/>
          <stop offset="1" stop-color="#80bfff"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="1200" fill="url(#shade)"/>
      <circle cx="1030" cy="170" r="115" fill="#9fffd5" opacity=".08"/>
      <circle cx="150" cy="790" r="150" fill="#80bfff" opacity=".07"/>
      <text x="88" y="94" fill="#9fffd5" font-family="Arial, sans-serif" font-size="21" font-weight="700" letter-spacing="6">ULQUIORRA-BOT  /  SOUND LAB</text>
      <text x="1112" y="94" fill="#ffffff" fill-opacity=".72" font-family="Arial, sans-serif" font-size="17" text-anchor="end" letter-spacing="3">COVER STUDY  01</text>
      <rect x="266" y="161" width="668" height="668" rx="8" fill="none" stroke="url(#accent)" stroke-width="3" opacity=".9"/>
      <path d="M88 855h78" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/>
      ${titleText}
      <text x="88" y="1040" fill="#c6d1de" font-family="Arial, sans-serif" font-size="27" letter-spacing="1">${safeArtist}</text>
      ${waveform}
      <rect x="88" y="1122" width="1024" height="2" fill="#ffffff" fill-opacity=".25"/>
      <rect x="88" y="1122" width="414" height="2" fill="url(#accent)"/>
      <text x="88" y="1165" fill="#ffffff" fill-opacity=".62" font-family="Arial, sans-serif" font-size="15" letter-spacing="3">MUSIC COVER PREVIEW</text>
      <text x="1112" y="1165" fill="#9fffd5" font-family="Arial, sans-serif" font-size="15" text-anchor="end" letter-spacing="3">ULQUIORRA-BOT</text>
    </svg>
  `);

  const [background, cover, frame] = await Promise.all([
    sharp(imageBuffer)
      .rotate()
      .resize(CANVAS_SIZE, CANVAS_SIZE, { fit: "cover" })
      .blur(36)
      .modulate({ brightness: 0.34, saturation: 0.8 })
      .png()
      .toBuffer(),
    sharp(imageBuffer)
      .rotate()
      .resize(COVER_SIZE, COVER_SIZE, { fit: "cover" })
      .png()
      .toBuffer(),
    sharp(overlay).png().toBuffer(),
  ]);

  return sharp(background)
    .composite([
      { input: cover, left: 275, top: 170 },
      { input: frame },
    ])
    .png()
    .toBuffer();
}
