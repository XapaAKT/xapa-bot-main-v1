import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const baileysDirectory = resolve(root, "node_modules", "baileys");
const packagePath = resolve(baileysDirectory, "package.json");
const sourcePath = resolve(
  baileysDirectory,
  "src",
  "Socket",
  "messages-send.js",
);
const defaultsPath = resolve(
  baileysDirectory,
  "src",
  "Defaults",
  "index.js",
);

function patchBlock(source, { label, pattern, patchedPattern, replacement }) {
  if (patchedPattern.test(source)) {
    return source;
  }

  const match = pattern.exec(source);
  if (!match) {
    throw new Error(
      `Baileys chat-theme patch could not find the expected ${label} block.`,
    );
  }

  const newline = match[0].includes("\r\n") ? "\r\n" : "\n";
  return source.replace(pattern, replacement(match[1], newline));
}

const patchType = {
  label: "stanza type",
  pattern:
    /^([ \t]*)if \(message\.protocolMessage\?\.type === proto\.Message\.ProtocolMessage\.Type\.CHAT_THEME_SETTING\) \{\r?\n\1    return 'chat_theme';\r?\n\1\}/m,
  patchedPattern:
    /^([ \t]*)if \(message\.protocolMessage\?\.type === proto\.Message\.ProtocolMessage\.Type\.CHAT_THEME_SETTING\) \{\r?\n\1    return 'media';\r?\n\1\}/m,
  replacement: (indent, newline) =>
    `${indent}if (message.protocolMessage?.type === proto.Message.ProtocolMessage.Type.CHAT_THEME_SETTING) {${newline}${indent}    return 'media';${newline}${indent}}`,
};

const patchMediaType = {
  label: "encrypted media type",
  pattern:
    /^([ \t]*)const mediaType = getMediaType\(innerMessage\);\r?\n\1if \(mediaType\) \{\r?\n\1    extraAttrs\['mediatype'\] = mediaType;\r?\n\1\}/m,
  patchedPattern:
    /^([ \t]*)const isChatTheme = innerMessage\?\.protocolMessage\?\.type === proto\.Message\.ProtocolMessage\.Type\.CHAT_THEME_SETTING;\r?\n\1const mediaType = isChatTheme \? 'chat_theme' : getMediaType\(innerMessage\);/m,
  replacement: (indent, newline) =>
    [
      `${indent}const isChatTheme = innerMessage?.protocolMessage?.type === proto.Message.ProtocolMessage.Type.CHAT_THEME_SETTING;`,
      `${indent}const mediaType = isChatTheme ? 'chat_theme' : getMediaType(innerMessage);`,
      `${indent}if (mediaType) {`,
      `${indent}    extraAttrs['mediatype'] = mediaType;`,
      `${indent}}`,
    ].join(newline),
};

const patchWallpaperMediaPath = {
  label: "wallpaper upload path",
  pattern:
    /^([ \t]*)'product-catalog-image': '\/product\/image',\r?\n/m,
  patchedPattern:
    /^[ \t]*'chat-wallpaper': '\/mms\/chat-wallpaper-image',/m,
  replacement: (indent, newline) =>
    `${indent}'chat-wallpaper': '/mms/chat-wallpaper-image',${newline}${indent}'product-catalog-image': '/product/image',${newline}`,
};

const installedPackage = JSON.parse(await readFile(packagePath, "utf8"));
if (installedPackage.name !== "@rexxhayanasi/elaina-baileys") {
  throw new Error(
    `Expected @rexxhayanasi/elaina-baileys at node_modules/baileys, found ${installedPackage.name}.`,
  );
}

const original = await readFile(sourcePath, "utf8");
const withMediaType = patchBlock(original, patchMediaType);
const patched = patchBlock(withMediaType, patchType);
const originalDefaults = await readFile(defaultsPath, "utf8");
const patchedDefaults = patchBlock(originalDefaults, patchWallpaperMediaPath);

if (patched !== original) {
  await writeFile(sourcePath, patched, "utf8");
  console.log("Applied the Baileys chat-theme envelope patch.");
} else {
  console.log("Baileys chat-theme envelope patch is already applied.");
}

if (patchedDefaults !== originalDefaults) {
  await writeFile(defaultsPath, patchedDefaults, "utf8");
  console.log("Applied the Baileys chat-wallpaper upload path patch.");
} else {
  console.log("Baileys chat-wallpaper upload path patch is already applied.");
}
