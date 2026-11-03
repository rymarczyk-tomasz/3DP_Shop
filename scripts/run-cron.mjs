// Runs one cron job against the local server: npm run cron -- expire-unpaid-orders
import "dotenv/config";

const job = process.argv[2];
const baseUrl = process.env.CRON_BASE_URL ?? "http://localhost:3000";
const secret = process.env.CRON_SECRET;

if (!job || !secret) {
  console.error("Usage: npm run cron -- <job>, with CRON_SECRET set in .env");
  process.exit(1);
}

const response = await fetch(`${baseUrl}/api/cron/${encodeURIComponent(job)}`, {
  method: "POST",
  headers: { authorization: `Bearer ${secret}` },
});
console.log(response.status, await response.text());
process.exit(response.ok ? 0 : 1);
