# ATD: API Technical Design

**Product:** Jodi Matrimony API Lab, version 1.1.0
**Related files:** contract in `03-api-spec/matrimony-api.yaml`, payload rules in `01-schemas/`, shared behaviours in `02-traits/traits.raml`.

## 1. Technology

| Part | Choice |
| --- | --- |
| Runtime | Node.js 18 or newer, no npm dependencies |
| Server | Built-in `http` module in `server.js` |
| Storage | In-memory objects, saved to `data/db.json` after each change |
| Passwords | `scrypt` hash with a random salt |
| Tokens | Random 32-character hex string, held in a server-side map |
| Live Inspector | Server-Sent Events (SSE) |
| Front end | One file, `public/index.html` |
| Tests | REST Assured 5.5.0, JUnit 5, Maven; Node smoke test |

## 2. API conventions

- JSON in and out. Request bodies need `Content-Type: application/json`, except the form variant of the token call.
- Successful bodies are `{ "data": ... }`, lists add `{ "meta": ... }`.
- Errors are `{ "error": { "code", "message", "details?" } }`.
- Created items return 201 with a `Location` header. Deletes return 204 with no body.
- IDs are integers. Dates are ISO 8601 strings in UTC.
- Responses carry `X-Request-Id` and `X-Response-Time`. List responses carry `X-Total-Count`.
- CORS is open (`*`) so browser tools can call the API.

## 3. Order of checks

Each request is checked in this fixed order. The first failure stops the request.

1. Route and method: 404 `ROUTE_NOT_FOUND`, 405 `METHOD_NOT_ALLOWED`
2. Body format: 415 `UNSUPPORTED_MEDIA_TYPE`, 400 `INVALID_JSON`, 413 `PAYLOAD_TOO_LARGE`
3. Token: 401 `UNAUTHORIZED`, `INVALID_TOKEN` or `TOKEN_EXPIRED`
4. Path id: 400 `VALIDATION_ERROR` for a non-number
5. Item exists: 404 `NOT_FOUND`
6. Ownership: 403 `FORBIDDEN`
7. Body or query fields: 400 `VALIDATION_ERROR` with `details`
8. Business rules: 409 or 422

For `GET /api/profiles`, the token check (step 3) runs before the query check (step 7), so a bad query without a token gives 401.

## 4. Authentication design

```
POST /api/auth/token  { email, password }   ->  { access_token, token_type: "Bearer", expires_in }
GET  /api/profiles    Authorization: Bearer <access_token>
```

| Item | Design |
| --- | --- |
| Token store | `sessions` map: token -> `{ userId, expiresAt }` |
| Lifetime | `tokenTtlSeconds`, default 600, range 5 to 86400 |
| Expiry | Checked on every call. Expired tokens return `TOKEN_EXPIRED`, and are removed an hour later. |
| Logout | Deletes the token |
| Restart | All tokens are lost, so clients log in again |
| Token mode | `requireToken` (default on) decides whether the two profile reads need a token. All other protected routes always need one. |
| Admin routes | Protected by `X-Admin-Key` only when `ADMIN_KEY` is set on the server |

## 5. Validation rules

Field rules are defined once in `server.js` and mirrored in `01-schemas/`.

| Object | Field | Rule |
| --- | --- | --- |
| Register | `name` | string, 2 to 60, required |
| | `email` | string, up to 100, valid email format, required |
| | `password` | string, 8 to 64, one letter and one digit, required |
| Profile | `name` | string, 2 to 60, required |
| | `age` | integer, 18 to 70, required |
| | `gender` | Male, Female, Other, required |
| | `maritalStatus` | Never Married, Divorced, Widowed, required |
| | `religion` | Hindu, Muslim, Christian, Sikh, Jain, Buddhist, Other, required |
| | `city` | string, 2 to 40, required |
| | `education`, `profession` | string, 2 to 60, required |
| | `heightCm` | integer, 120 to 220, optional |
| | `about` | string, up to 300, optional |
| Interest | `message` | string, up to 200, optional |
| Decision | `status` | `accepted` or `declined`, required |

Unknown body fields are rejected with 400. Every problem is collected, so `error.details` can hold several entries.

## 6. Status code matrix

| Code | Meaning in this API | Error codes |
| --- | --- | --- |
| 200 | Read or update succeeded | |
| 201 | Created | |
| 204 | Deleted or logged out, no body | |
| 400 | Bad input | `VALIDATION_ERROR`, `INVALID_JSON`, `UNSUPPORTED_GRANT_TYPE` |
| 401 | Not authenticated | `UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` |
| 403 | Authenticated but not allowed | `FORBIDDEN`, `PROFILE_REQUIRED`, `ADMIN_KEY_REQUIRED` |
| 404 | Missing item or route | `NOT_FOUND`, `ROUTE_NOT_FOUND` |
| 405 | Wrong method (an `Allow` header lists the right ones) | `METHOD_NOT_ALLOWED` |
| 409 | Conflict with existing data | `EMAIL_EXISTS`, `PROFILE_EXISTS`, `ALREADY_SENT`, `ALREADY_DECIDED` |
| 413 | Body too large | `PAYLOAD_TOO_LARGE` |
| 415 | Wrong Content-Type | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Valid format, breaks a rule | `CANNOT_SELF_INTEREST` |
| 500 | Unexpected fault | `INTERNAL_ERROR` |

## 7. Data model

| Table | Fields |
| --- | --- |
| `users` | id, name, email (unique), passwordHash, createdAt |
| `profiles` | id, userId (one profile per user), name, age, gender, maritalStatus, religion, city, education, profession, heightCm, about, createdAt, updatedAt |
| `interests` | id, fromProfileId, toProfileId, message, status (pending, accepted, declined), createdAt, respondedAt |

The API never returns `passwordHash`, `userId` or a user's email in a profile.

## 8. Persistence

- State is written to `data/db.json` 200 ms after each non-GET call, using a temporary file and a rename, so a crash cannot leave half a file.
- On start the file is loaded. If it is missing or damaged, seed data is used (13 profiles, 14 users including the demo teacher).
- `POST /api/admin/reset` returns to seed data. `DATA_FILE=off` turns saving off.
- Tokens are never saved.

## 9. Live Inspector

Each request records a trace: Request, Auth, Validate, Database, Response. The server sends it over SSE (`/api/events`) to the page. The header `X-Slow-Mode` adds a delay per step so students can watch. The last requests are kept in a log with a fixed size.

## 10. Configuration

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | 3000 | Port to listen on |
| `PUBLIC_MODE` | off | Hides tokens and Authorization headers in logs, hides LAN addresses, trusts `X-Forwarded-For` |
| `ADMIN_KEY` | none | Required in `X-Admin-Key` for reset and settings |
| `REQUIRE_TOKEN` | on | `0` starts with token mode off |
| `TOKEN_TTL_SECONDS` | 600 | Starting token lifetime |
| `DATA_FILE` | `data/db.json` | Save location, or `off` |

## 11. Security notes

- Passwords are hashed, never logged, and shown as redacted in the Inspector.
- Public mode masks `access_token` and `token` values in logs.
- The product is for classroom use. There is no rate limiting, no HTTPS inside the app (the host provides it) and no real user data should be entered.

## 12. Test strategy

| Layer | What |
| --- | --- |
| Smoke test (`node smoke-test.js`) | 66 checks of the live API |
| REST Assured classes | `AuthApiTest`, `TokenApiTest`, `ProfileCrudApiTest`, `SearchApiTest`, `NegativeApiTest`, `InterestFlowApiTest`, `ContractApiTest` |
| Contract checks | Responses are validated against `01-schemas/` |
| Data rule | Every test creates its own user. No test asserts exact totals. |

## 13. Known limits

- One server process; no clustering.
- A sleeping or deleted Codespace stops the API and may remove saved data.
- Repeating a query parameter, such as `minAge=30&minAge=40`, gives a meaningless result.
- Unknown query parameters are ignored.
