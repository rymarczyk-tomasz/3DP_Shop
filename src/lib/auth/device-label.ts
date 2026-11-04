// A coarse device description for the "new sign-in" e-mail and the session row, such as
// "Safari na iPhonie". The full User-Agent is never stored (docs/SECURITY.md, section 1).

const browsers: [RegExp, string][] = [
  [/Edg(A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/CriOS\/|Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const systems: [RegExp, string][] = [
  [/iPhone/, "iPhonie"],
  [/iPad/, "iPadzie"],
  [/Android/, "Androidzie"],
  [/Windows/, "Windowsie"],
  [/Macintosh|Mac OS X/, "Macu"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linuksie"],
];

function firstMatch(userAgent: string, table: [RegExp, string][]): string | null {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

export function deviceLabel(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null;
  const browser = firstMatch(userAgent, browsers);
  const system = firstMatch(userAgent, systems);
  if (browser && system) return `${browser} na ${system}`;
  return browser ?? (system ? `przeglądarka na ${system}` : null);
}
