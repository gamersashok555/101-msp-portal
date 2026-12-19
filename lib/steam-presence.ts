export const RP_SERVER = "193.164.16.98:1987";
export const GMOD_APP_ID = "4000";

export type SteamPresence = "server" | "gmod" | "steam" | "offline" | "unknown" | "unlinked";

export type SteamPlayer = {
  steamid?: string;
  communityvisibilitystate?: number;
  personastate?: number;
  gameid?: string;
  gameserverip?: string;
};

export type PersonnelPresence = {
  personnelId: string;
  status: SteamPresence;
  steamId64?: string;
};

export function parseSteamId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const id = /^https:\/\/steamcommunity\.com\/profiles\/(\d{17})\/?$/i.exec(text)?.[1] ?? text;
  if (!/^\d{17}$/.test(id)) return null;
  const numeric = BigInt(id);
  // Individual public Steam account IDs: base + unsigned 32-bit account number.
  return numeric > BigInt("76561197960265728") && numeric <= BigInt("76561202255233023") ? id : null;
}

export function classifySteamPlayer(player: SteamPlayer | undefined, targetAddress = RP_SERVER): SteamPresence {
  if (!player) return "unknown";
  if (player.gameid === GMOD_APP_ID) {
    return player.gameserverip?.trim() === targetAddress ? "server" : "gmod";
  }
  if (player.communityvisibilitystate !== 3) return "unknown";
  if (typeof player.personastate !== "number") return "unknown";
  if (player.personastate === 0) return "offline";
  if (player.personastate >= 1 && player.personastate <= 6) return "steam";
  return "unknown";
}
