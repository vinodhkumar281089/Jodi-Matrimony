# Jodi · Matrimony API Lab

A small matrimony web app with a real REST API behind it, built for teaching **API automation testing with REST Assured**.

Students do not just see test results. They watch every request travel through the server, see the database change, and get the REST Assured code for any call with one click.

```
 ┌──────────── Browser (http://localhost:3000) ─────────────┐
 │  Jodi app (left)            │  API Inspector (right)      │
 │  browse, register, profile  │  pipeline · live calls ·    │
 │  interests                  │  database · playground      │
 └──────────────┬──────────────┴───────────────▲─────────────┘
                │ REST calls                   │ live stream (SSE)
                ▼                              │
        Node API server  ◄──────  REST Assured tests (students' laptops)
        (in-memory database)
```

## 1. Start it (teacher machine)

Needs Node.js 18 or newer. There is nothing to install.

```bash
node server.js
```

Open **http://localhost:3000**. The terminal also prints a LAN address such as `http://192.168.1.20:3000`. Give that address to students on the same Wi-Fi or LAN. If they cannot connect, allow port 3000 through your firewall.

Demo logins (password for all of them is `Test@1234`):

| User | Why it is useful |
|---|---|
| `priya.sharma@example.com` | Has a profile and one interest waiting to be accepted |
| `demo@example.com` | Has no profile yet, so it is good for demonstrating "create profile" |

The data lives in memory. Restart the server, or press **Reset data** in the Inspector, to get back to the starting state. Everyone is logged out on reset.

> Classroom use only. The reset, debug and Inspector endpoints are open on purpose and there is no HTTPS.

## 2. What the class sees

**App (left).** Every button carries its HTTP verb (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`). Browser validation is switched off on purpose, so you can type an age of 15 and watch the API reject it. That is the point: the API is the source of truth.

**Inspector (right).**

| Part | What it shows |
|---|---|
| Pipeline | Each call walks through Request → Auth → Validate → Database → Response. Turn on **Slow motion** and it lights up one stage at a time, with the server's own message for each step. |
| Live calls | Every request and response: headers, bodies, status, time, and the server trace. Filter by **From this app**, **From REST Assured & other tools**, or **Errors**. |
| Live calls → REST Assured | Open any call to see the same request as `given() / when() / then()` code, with assertions generated from the real response. Copy it straight into a test. |
| Database | The users, profiles, interests and sessions tables, live. New rows flash green, changed rows flash yellow. Passwords appear as hashes. |
| Playground | A mini Postman with 21 ready-made requests, including 13 negative tests. Each one shows PASS or FAIL against the status code it should return. |

Calls made by REST Assured are recognised automatically (its HTTP client identifies itself) and tagged **REST Assured** with the sender's IP address. In a full classroom, every student can find their own calls.

## 3. The API

`GET /api` returns this catalogue as JSON. Responses use one shape: `{ "data": … }` for success (lists add `"meta"`), and `{ "error": { "code", "message", "details" } }` for failures.

| Method and path | Auth | Success | Failures |
|---|---|---|---|
| `GET /api/health` | no | 200 | |
| `POST /api/auth/register` | no | 201 | 400, 409, 415 |
| `POST /api/auth/login` | no | 200 + token | 400, 401 |
| `POST /api/auth/token` | no | 200 + `access_token` (JSON or form body) | 400, 401 |
| `GET /api/settings` | no | 200 | |
| `GET /api/auth/me` | yes | 200 | 401 |
| `POST /api/auth/logout` | yes | 204 | 401 |
| `GET /api/profiles` | token (when token mode is on) | 200 | 400, 401 |
| `GET /api/profiles/{id}` | token (when token mode is on) | 200 | 400, 401, 404 |
| `POST /api/profiles` | yes | 201 + `Location` | 400, 401, 409 |
| `PUT /api/profiles/{id}` | yes (owner) | 200 | 400, 401, 403, 404 |
| `PATCH /api/profiles/{id}` | yes (owner) | 200 | 400, 401, 403, 404 |
| `DELETE /api/profiles/{id}` | yes (owner) | 204 | 400, 401, 403, 404 |
| `POST /api/profiles/{id}/interests` | yes | 201 | 400, 401, 403, 404, 409, 422 |
| `GET /api/interests?box=received\|sent` | yes | 200 | 400, 401 |
| `PUT /api/interests/{id}` | yes (receiver) | 200 | 400, 401, 403, 404, 409 |
| `DELETE /api/interests/{id}` | yes (sender) | 204 | 401, 403, 404, 409 |
| `PUT /api/admin/settings` | admin key (if set) | 200 | 400, 403 |
| `POST /api/admin/reset` | admin key (if set) | 200 | 403 |
| `GET /api/debug/status/{code}` | no | any code you ask for | 400 |
| `GET /api/debug/delay/{ms}` | no | 200 after a delay (max 10000) | 400 |

Search filters on `GET /api/profiles`: `gender`, `religion`, `maritalStatus`, `city`, `q`, `minAge`, `maxAge`, `sort` (`id`, `age`, `name`, each with an optional `-` prefix for descending), `page`, `limit`.

Auth is a bearer token: get one, then send `Authorization: Bearer <token>`.

### How a student calls a protected GET (the token lesson)

Token mode is **on by default**: the profile reads need a token, and a token lives 10 minutes. Two steps:

```bash
# 1. get a token (JSON body)
curl -X POST $BASE/api/auth/token -H "Content-Type: application/json" \
     -d '{"email":"priya.sharma@example.com","password":"Test@1234"}'
#    -> {"access_token":"…","token_type":"Bearer","expires_in":600}
#    (real OAuth servers use a form body; this works too:)
#    curl -X POST $BASE/api/auth/token -d "grant_type=password&username=priya.sharma@example.com&password=Test@1234"

# 2. use it
curl $BASE/api/profiles -H "Authorization: Bearer <access_token>"
```

| Header | When | Value |
|---|---|---|
| `Authorization` | every profile call while token mode is on | `Bearer <access_token>` |
| `Content-Type` | any request with a JSON body | `application/json` (form token call: `application/x-www-form-urlencoded`) |
| `Accept` | optional | `application/json` |

Error codes to show: no header → 401 `UNAUTHORIZED`; made-up token → 401 `INVALID_TOKEN`; old token → 401 `TOKEN_EXPIRED` (request a new one); wrong scheme such as `Basic` → 401 `UNAUTHORIZED`.

**Teacher controls** (Inspector → *Token settings*, or `PUT /api/admin/settings` with the `X-Admin-Key` header when `ADMIN_KEY` is set): switch token mode on or off, and set the token lifetime from 5 s to 24 h. Set 30 s to let students watch a token expire. The environment variables `REQUIRE_TOKEN=0` and `TOKEN_TTL_SECONDS=…` set the starting values.

**The order of checks is always the same for update calls**, so students can predict the status code: 405/404 route → 415/400 body format → 401 token → 400 path id → 404 not found → 403 not yours → 400 body fields → 409/422 business rules.

Status codes worth discussing: 400 vs 422 (bad format vs. valid format that breaks a rule), 401 vs 403 (who are you vs. you may not), 404 on a missing id vs. 400 on `abc`, 409 for duplicates, 204 with no body, 405 with an `Allow` header, 415 for the wrong `Content-Type`.

**Saved data.** Users, profiles and interests are saved to `data/db.json` after every change, so accounts survive a restart (the file is not in Git). Tokens are not saved, so students log in again after a restart. `POST /api/admin/reset` returns to the seed data. Set `DATA_FILE=off` to keep everything in memory only.

## 4. The student project (REST Assured)

Needs JDK 17+ and Maven.

```bash
cd rest-assured-tests
mvn test -DbaseUrl=http://192.168.1.20:3000      # use the teacher's address
mvn test -DbaseUrl=http://192.168.1.20:3000 -DslowMs=800    # animate my calls in the Inspector
mvn test -Dtest=AuthApiTest                      # one class only
```

| Class | Lesson |
|---|---|
| `AuthApiTest` | Status codes, JSON body assertions, error shapes |
| `ProfileCrudApiTest` | CRUD with chaining: `extract().path()` feeds the next call, path parameters |
| `SearchApiTest` | Query params, `everyItem`, pagination, sorting, GPath `find {}`, parameterized tests |
| `NegativeApiTest` | 401/403/404/405/415, malformed JSON, status-code matrix, response time |
| `InterestFlowApiTest` | A two-user workflow with ordered steps |
| `ContractApiTest` | JSON-schema validation, POJO deserialization, headers |
| `TokenApiTest` | Requesting a token (JSON and form), the `Authorization` header, 401 variants, logout |

`BaseApiTest` shows a reusable `RequestSpecification`, an `authSpec` that already carries the Bearer token, and the helper methods. All tests create their own users and avoid exact counts, so many students can run them against the same server at once. Use `-DresetData=true` only when you are the only one on the server.

## 5. A 45-minute teaching script

1. **See the app (5 min).** Browse, filter by city and age. Point at the Inspector: each click is a `GET` with query parameters. Open a call and read the headers.
2. **Slow motion (5 min).** Set 1 s per step. Register a user. Walk the class through Request → Validate → Database. Switch to the Database tab and show the new row and the hashed password.
3. **Make it fail (10 min).** Register with email `abc` and a short password. Show the 400 and the `details` array. Open the Playground, run the negative tests one by one and talk about each status code.
4. **From click to test (10 min).** Open a call, copy its REST Assured snippet, paste it into `AuthApiTest`, run it. Then ask which parts of `given/when/then` map to which part of the HTTP message.
5. **Students run their own (15 min).** Everyone runs `mvn test` against your address. Switch the filter to **From REST Assured & other tools** and watch the class's calls arrive. Add `-DslowMs=800` and let one student's test animate on the projector.

## 6. Exercises for students

1. Write a test that logs in as `priya.sharma@example.com` and asserts `data.user.name`.
2. Search `?gender=Female&minAge=26&maxAge=30` and assert every result is inside the range.
3. Assert that `GET /api/profiles?limit=3&page=2` returns exactly 3 items and that `meta.totalPages` is at least 2.
4. Register a user, log in, create a profile, delete it, and prove with a `GET` that it is gone (404).
5. Prove that user A cannot `PUT` user B's profile (403) and that B's profile is unchanged afterwards.
6. Send an interest from A to B, accept it as B, then verify A sees `accepted` in the `sent` box.
7. Write a data-driven test (`@CsvSource`) for 8 invalid register bodies, each with the expected field in `error.details.field`.
8. Use `Response.time()` on `/api/debug/delay/2000` and assert that a 1 second limit would fail.
9. Extend `profile-response-schema.json` so an invalid `gender` fails validation, then break the server response on purpose to see the schema test catch it.
10. Request a token, call `GET /api/profiles` with it, then ask your teacher for a 30 s lifetime and write a test that waits, expects 401 `TOKEN_EXPIRED`, then gets a new token and succeeds.
11. Find the "bug" in the contract: which endpoints return `Location`, and which should but do not? (`POST /api/auth/register` returns `/api/auth/me`. Is that correct REST?)

## 7. Files

```
server.js               the whole API (no dependencies)
public/index.html       the app and the Inspector
smoke-test.js           node smoke-test.js  → 66 checks of the API (server must be running)
rest-assured-tests/     Maven project with the sample tests
```

Change the port with `PORT=4000 node server.js`.

## 8. Put it online (free hosting on Render)

Students then open one link from anywhere and point REST Assured at the same link. Nothing to install except Java and Maven for their own tests.

1. **GitHub.** Create a free account at github.com. Click **New repository**, name it `jodi-matrimony-lab`, keep it Public, create it. Click **uploading an existing file**, drag in everything from the unzipped folder (including `server.js`, `package.json`, `render.yaml`, `public/` and `rest-assured-tests/`) and press **Commit changes**.
2. **Render.** Create a free account at render.com using **Sign in with GitHub**.
3. **New Web Service.** Click **New +** → **Web Service** → pick your `jodi-matrimony-lab` repository. Choose: Runtime **Node**, Build Command `echo no build needed`, Start Command `node server.js`, Instance type **Free**.
4. **Environment variables.** Add `PUBLIC_MODE` = `1` and `ADMIN_KEY` = a secret word only you know. (Or choose **New +** → **Blueprint** instead, and Render reads `render.yaml` and asks only for the `ADMIN_KEY`.)
5. **Deploy.** After a few minutes Render shows your link, such as `https://jodi-matrimony-lab.onrender.com`. Open it in Chrome. That is the app and the Inspector. Give the same link to students.
6. **Students run tests:** `mvn test -DbaseUrl=https://jodi-matrimony-lab.onrender.com`

What `PUBLIC_MODE=1` changes on a shared server:
- The Inspector hides other people's `Authorization` headers and shows only the first characters of tokens in the logs.
- The Reset button and `POST /api/admin/reset` need your `ADMIN_KEY` (send it as the `X-Admin-Key` header, or type it when the app asks).
- Each student's calls show their own IP address (from `X-Forwarded-For`), so they can find their own calls in a busy class.

Things to tell students and yourself:
- **Everything is shared.** All students see the same profiles, the same Live calls list and the same Database tab, emails included. Tell them to use fake emails such as `student12@example.com`.
- **Free servers sleep** after about 15 minutes without traffic. The first request after that can take up to a minute. Open the link yourself a few minutes before class. The sample tests already wait for it.
- **Data resets** whenever the server restarts or wakes up, because it is stored in memory. If you later want it to persist, switch to a database (for example Render's free Postgres).
- **Free plan limits change.** Check render.com/pricing for the current rules. Railway, Fly.io and Replit work with the same files (`node server.js`, set `PORT` from the host).

To change the app later, edit the files on GitHub (pencil icon) or upload new ones. Render redeploys automatically after each commit.
