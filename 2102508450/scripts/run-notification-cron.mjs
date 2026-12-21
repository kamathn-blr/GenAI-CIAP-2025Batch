import { readFile } from "node:fs/promises";

const text = await readFile(".env", "utf8");
const env = Object.fromEntries(text.split(/\r?\n/).map((line) => {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (!match) return ["", ""];
  return [match[1], match[2].replace(/^(["'])(.*)\1$/, "$2")];
}).filter(([key]) => key));
if (!env.CRON_SECRET) {
  console.error("Set CRON_SECRET in .env first.");
  process.exit(2);
}
const response = await fetch("http://localhost:3000/api/cron/notifications", {
  method: "POST",
  headers: { authorization: `Bearer ${env.CRON_SECRET}` },
});
const result = await response.json();
console.log(JSON.stringify(result, null, 2));
if (!response.ok) process.exit(1);
