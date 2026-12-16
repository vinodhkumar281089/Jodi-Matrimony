# APD: API Product Design

**Product:** Jodi Matrimony API Lab, version 1.1.0
**Owner:** the course teacher
**Purpose of this document:** says what the API is for, who uses it and what it must do, in business terms. How it is built is in `05-ATD-API-Technical-Design.md`.

## 1. Product summary

Jodi Matrimony API Lab is a practice backend with a matrimony-style web app on top. Students learn API test automation (REST Assured) by calling a real API and watching each call, step by step, in a live Inspector next to the app.

## 2. Users

| User | Goal | How they use the product |
| --- | --- | --- |
| Student | Write and run API tests | Calls the API from REST Assured, Postman or curl; watches the Inspector |
| Teacher | Run a class and explain what happens | Projects the Inspector, switches token mode, sets token lifetime, resets data |
| App visitor (demo) | See what the calls look like in a real app | Browses profiles and sends interests in the web app |

## 3. Product goals

1. Every HTTP idea a student must learn appears in at least one endpoint: methods, status codes, headers, query parameters, bodies, auth and errors.
2. Failures are predictable and documented, so a test can assert the exact status and error code.
3. Many students can share one server at once without breaking each other's tests.
4. A student can go from zero to a passing GET test in 10 minutes.

## 4. API products (capabilities)

| Product area | What it offers | Main endpoints |
| --- | --- | --- |
| Accounts | Register, log in, see who I am, log out | `/api/auth/register`, `/login`, `/me`, `/logout` |
| Token service | Get a Bearer token the OAuth way (JSON or form) | `/api/auth/token` |
| Profiles | Search, read, create, replace, change and delete profiles | `/api/profiles`, `/api/profiles/{id}` |
| Interests | Send, list, accept, decline and withdraw interest | `/api/profiles/{id}/interests`, `/api/interests`, `/api/interests/{id}` |
| Teacher controls | Token mode, token lifetime, data reset | `/api/settings`, `/api/admin/settings`, `/api/admin/reset` |
| Test helpers | Get any status code or a delay on demand | `/api/debug/status/{code}`, `/api/debug/delay/{ms}` |
| Discovery | Machine-readable list of endpoints | `/api`, `/api/health` |

## 5. Business rules

| Area | Rule |
| --- | --- |
| Account | Email is unique, stored in lower case. Password has 8 to 64 characters with at least one letter and one digit. |
| Profile | A user can own one profile. Age is 18 to 70. Gender, marital status and religion come from fixed lists. |
| Ownership | Only the owner can replace, change or delete a profile. Others get 403. |
| Reading profiles | While token mode is on (default), reading profiles needs a valid token. |
| Interest | The sender needs a profile. A user cannot send interest to themselves or send it twice to the same profile. |
| Interest decision | Only the receiver can accept or decline, and only once. Only the sender can withdraw, and only while pending. |
| Deleting a profile | Its sent and received interests are deleted too. |
| Token | Lasts 10 minutes by default (teacher sets 5 seconds to 24 hours). It ends at logout, at expiry and at server restart. |

## 6. User journeys

1. **First GET test.** Get a token, call `GET /api/profiles` with it, assert 200 and the body.
2. **Break it on purpose.** Send no token, a fake token and an expired token, and assert each 401 `error.code`.
3. **Full workflow.** Register, log in, create a profile, send an interest, accept it as the other user, check the `sent` box.
4. **Search practice.** Combine filters, sorting and paging, then send invalid values and read the 400 details.

## 7. Non-goals

- Not a production service: no real payments, photos, chat, email or password reset.
- No rate limiting, so there is no 429.
- No JWT. The token is opaque on purpose, so students focus on the header flow.

## 8. Success measures

| Measure | Target |
| --- | --- |
| Students who pass the first GET test in class | All of them |
| Status codes covered by endpoints | 200, 201, 204, 400, 401, 403, 404, 405, 409, 415, 422 |
| Smoke test | 66 of 66 checks pass |

## 9. Constraints and risks

| Item | Note |
| --- | --- |
| Data is shared | Everyone on the server sees the same profiles. Tests must not assert exact counts. |
| Hosting | The class runs in a GitHub Codespace. The address changes if a new Codespace is created. |
| Public exposure | A public URL can be used by anyone. Public mode hides tokens in logs, and `ADMIN_KEY` protects teacher endpoints. |
| Passwords in docs | The sample password `Test@1234` is public. Never reuse a real password. |

## 10. Versions

| Version | Change |
| --- | --- |
| 1.0 | Accounts, profiles, interests, Inspector |
| 1.1.0 | Token service, token on profile reads, token expiry, teacher settings, saved data |
