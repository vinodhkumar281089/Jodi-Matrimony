# Features: Jodi Matrimony API Lab

## A. The Jodi web app

| Feature | What it does |
| --- | --- |
| Browse profiles | Card list with filters: gender, religion, marital status, city, age range, text search, sort and paging |
| Log in prompt | Browsing needs a token, so logged-out visitors see a "Log in to browse profiles" panel |
| Register and log in | Create an account and get a token |
| Profile view | Open one profile in a window |
| My profile | Create, edit and delete my own profile |
| Interests | Send interest with a message, see received and sent, accept, decline or withdraw |
| Messages and errors | Clear messages for 401, expired token, 403, 404, 409 and validation errors |

## B. The API Inspector (teaching panel)

| Feature | What it does |
| --- | --- |
| Live calls | Every API call, from the app or from REST Assured, appears as it happens |
| Journey | Shows one call as a trip through a post office, told as a conversation between 16 characters in four zones (your computer, DNS lookup, the road and front door, inside the API): you, header clerk, body packer, sealer, IP finder with its three helpers (root, TLD and name server), home router, internet provider, delivery boy, front desk, security guard, clerk, archivist and reply postman. Each character speaks a line built from the real call, with Back, Next, Pause and Skip controls and a conversation log. A failed call stops at the character who refused it. It also shows: DNS, connecting, packets, the road, the security guard (token check), the clerk (PAPI validation), the archive (SAPI database) and the reply, with the milliseconds for each stage |
| 5-stage pipeline | Request, Auth, Validate, Database, Response shown for each call |
| Slow motion | Adds a delay per stage (or send `X-Slow-Mode` from tests) so a class can watch |
| Source filter | Show app calls only, or calls from REST Assured and other tools |
| Call details | Full request and response headers and bodies, with passwords hidden |
| REST Assured snippet | Generates `given() / when() / then()` code for the call, with token and form variants |
| cURL copy | Copies the call as a curl command |
| Database tab | Live tables of users (hashed passwords), profiles and interests |
| Playground | 28 ready-made calls in groups: Get a token, Happy path, Token negative tests, Other negative tests, Test helpers; each shows PASS or FAIL against its expected status |
| Base URL banner | Shows the address students put in `baseUrl` |

## C. API features

| Feature | Endpoints |
| --- | --- |
| Accounts | register, login, me, logout |
| Token service | `POST /api/auth/token` with JSON or form (`grant_type=password`) body |
| Token expiry | `TOKEN_EXPIRED`, `INVALID_TOKEN` and `UNAUTHORIZED` are separate errors |
| Profile search | gender, religion, maritalStatus, city, q, minAge, maxAge, sort, page, limit |
| Profile CRUD | POST, GET, PUT, PATCH, DELETE with owner checks |
| Interests | send, list received or sent, accept or decline, withdraw |
| Paging headers | `X-Total-Count`, `Location`, `Allow`, `X-Request-Id`, `X-Response-Time` |
| Teacher controls | token mode on or off, token lifetime 5 s to 24 h, data reset |
| Test helpers | `/api/debug/status/{code}`, `/api/debug/delay/{ms}` |
| Catalogue and health | `/api`, `/api/health`, `/api/settings` |

## D. Platform features

| Feature | Note |
| --- | --- |
| Saved data | `data/db.json` keeps accounts across restarts |
| Public mode | Hides tokens in logs, trusts forwarded IP |
| Admin key | `ADMIN_KEY` protects reset and settings |
| Password safety | scrypt hash, redacted in logs |
| Hosting | GitHub Codespace, also Docker and Render files |
| CORS | Open, so browser tools work |

## E. Teaching features

| Feature | Note |
| --- | --- |
| REST Assured project | 7 test classes covering auth, tokens, CRUD, search, negatives, workflows and contracts |
| Smoke test | 66 checks |
| Schemas and contract | JSON Schema, OpenAPI and RAML traits in this folder |
| Exercises | 11 student exercises in the README, including token expiry |
| 45-minute lesson plan | In the README |

## F. Not included

Photos, chat, payments, email, password reset, rate limiting, JWT, roles other than owner.
