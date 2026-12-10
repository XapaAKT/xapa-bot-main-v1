import { personalityMessages } from "./utils/personality.js";

export const welcomeMessage = personalityMessages.welcome;
export const exitMessage = personalityMessages.exit;

export function clearChat() {
  return `🗑️















































`;
}