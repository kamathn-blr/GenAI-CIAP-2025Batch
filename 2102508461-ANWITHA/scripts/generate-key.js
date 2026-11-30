// Prints new random secrets. Run with: npm run key
import { randomBytes } from 'node:crypto';

const apiKey = 'fk_' + randomBytes(24).toString('hex');
console.log('\nPaste these two lines into your .env file:\n');
console.log(`API_KEYS=web:${apiKey}:generate+export+webhook`);
console.log(`WEBHOOK_SECRET=${randomBytes(32).toString('hex')}`);
console.log(`\nThe key to type into the website is:\n${apiKey}\n`);
