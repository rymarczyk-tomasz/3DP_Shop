// Runs before every test file. A request to a real payment, shipping or invoice operator, the
// register of taxpayers, Have I Been Pwned or Google fails unless ALLOW_SANDBOX_TESTS=1 is set on
// purpose. Tests talk to fakes (vi.stubGlobal("fetch", ...)), which replace this guard; only code
// that reaches the real fetch meets it.
const operatorHosts =
  /(^|\.)(przelewy24\.pl|furgonetka\.pl|fakturownia\.pl|mf\.gov\.pl|pwnedpasswords\.com|googleapis\.com|google\.com)$/i;

const realFetch = globalThis.fetch;

function hostOf(input: Parameters<typeof fetch>[0]): string | null {
  try {
    const url = input instanceof Request ? input.url : input.toString();
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

globalThis.fetch = async (input, init) => {
  const host = hostOf(input);
  if (host && operatorHosts.test(host) && process.env.ALLOW_SANDBOX_TESTS !== "1") {
    throw new Error(
      `Test tried to reach ${host}. Tests use fakes; set ALLOW_SANDBOX_TESTS=1 to allow a real sandbox call.`,
    );
  }
  return realFetch(input, init);
};
