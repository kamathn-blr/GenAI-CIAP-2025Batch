# Programming Logic to Flowchart Generator

Type programming logic (English, pseudocode or code) and get an algorithm, a flowchart or both.
Built with HTML, CSS, JavaScript, Vercel Functions and the Gemini API.

## Folders
| Folder / file | What it does |
|---|---|
| public/ | The website and API documentation |
| api/v1/ | The API endpoints |
| lib/ | Gemini call, API key check, webhooks, export formats |
| scripts/ | Local server, key generator, tests |
| .env.example | List of settings (copy to .env) |

## Run on your computer (Node.js 22 or newer)
1. Open a terminal inside the `flowchart-generator` folder.
2. Make a copy of `.env.example` and name it `.env`.
3. Get a free Gemini key at https://aistudio.google.com/apikey and put it after `GEMINI_API_KEY=`.
4. Run `npm run key`. Paste the two printed lines into `.env`, replacing the empty `API_KEYS=` and `WEBHOOK_SECRET=` lines.
5. Run `npm run dev` and open http://localhost:3000
6. Type your logic and click Algorithm, Flowchart or Both. The website needs no key; other applications need one for `/api/v1/...`.

No `npm install` is needed. Run `npm test` to check the code (it does not use your Gemini key).

## Put it on Vercel
1. Create a new **private** repository on your own GitHub account.
2. Upload the project files to it. Do **not** upload `.env`.
3. On https://vercel.com choose Add New, then Project, and import that repository.
4. Keep Framework Preset as **Other**. Do not set a build command.
5. Under Environment Variables add `GEMINI_API_KEY`, `GEMINI_MODEL`, `API_KEYS`, `WEBHOOK_SECRET`.
6. Click Deploy. If you change a variable later, redeploy.

## API
See `/docs.html` and `/openapi.json` on the running site.

## Security
- Secrets are read from environment variables only.
- API keys have separate permissions. Other applications must send one.
- The website route needs no key. It checks the request origin and limits each visitor to 5 per minute. This is a basic safeguard, not authentication, because a script can fake the origin.
- Webhooks are signed with HMAC-SHA256, must use https and cannot target private addresses.

## Limitations
- There is no database, so charts and webhook addresses are not saved. The webhook address is sent with each request (or set as `WEBHOOK_URL`).
- Webhooks are tried once.
- The free Gemini tier limits how many requests can be made.
