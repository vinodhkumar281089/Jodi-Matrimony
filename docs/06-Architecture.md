# Architecture: Jodi Matrimony API Lab

Diagrams use Mermaid, which GitHub shows as pictures.

## 1. System context

```mermaid
flowchart LR
    S[Student tools<br/>REST Assured, Postman, curl] -->|HTTPS + Bearer token| H
    B[Browser<br/>Jodi app + API Inspector] -->|HTTPS| H
    T[Teacher] -->|Token settings, reset| B
    subgraph H[GitHub Codespace, port 3000]
      N[Node.js server<br/>server.js]
      F[(data/db.json)]
      N --- F
    end
    N -->|SSE live events| B
```

## 2. Inside the server

```mermaid
flowchart TB
    R[HTTP request] --> C[CORS and logging]
    C --> RT{Route found?}
    RT -- no --> E404[404 / 405]
    RT -- yes --> BD[Read body<br/>JSON or form]
    BD --> AU{Token needed?}
    AU -- yes, bad --> E401[401 error]
    AU -- ok --> VA[Validate path, query, body]
    VA -- invalid --> E400[400 + details]
    VA -- ok --> BR[Business rules]
    BR -- broken --> E409[403 / 404 / 409 / 422]
    BR -- ok --> DB[(In-memory database)]
    DB --> RS[Response 2xx]
    DB -.save after change.-> FILE[(db.json)]
    E401 --> LG
    E400 --> LG
    E404 --> LG
    E409 --> LG
    RS --> LG[Trace record + log]
    LG --> SSE[SSE stream to Inspector]
```

## 3. Layers

| Layer | Where | Job |
| --- | --- | --- |
| Presentation | `public/index.html` | Jodi app (left) and API Inspector (right): Live calls, Database tab, Playground, REST Assured snippet generator |
| API | `server.js` routes | 22 endpoints, one handler each |
| Cross-cutting | `server.js` helpers | Auth check, validation, error shape, redaction, trace steps |
| Data | in-memory objects | `users`, `profiles`, `interests`, `sessions` |
| Storage | `data/db.json` | Saved copy of users, profiles and interests |

## 4. Token flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    C->>A: POST /api/auth/token {email, password}
    A->>A: check scrypt hash, create token, set expiry
    A-->>C: 200 {access_token, token_type, expires_in}
    C->>A: GET /api/profiles + Authorization: Bearer token
    A->>A: look up token, check expiry
    A-->>C: 200 {data, meta}
    Note over C,A: After expires_in seconds
    C->>A: GET /api/profiles + same token
    A-->>C: 401 TOKEN_EXPIRED
    C->>A: POST /api/auth/token (new token)
```

## 5. Interest workflow

```mermaid
stateDiagram-v2
    [*] --> pending: POST /api/profiles/{id}/interests (201)
    pending --> accepted: receiver PUT status=accepted
    pending --> declined: receiver PUT status=declined
    pending --> [*]: sender DELETE (204)
    accepted --> [*]: no change allowed (409)
    declined --> [*]: no change allowed (409)
```

## 6. Data model

```mermaid
erDiagram
    USER ||--o| PROFILE : owns
    PROFILE ||--o{ INTEREST : sends
    PROFILE ||--o{ INTEREST : receives
    USER { int id string name string email string passwordHash }
    PROFILE { int id int userId string name int age string gender string maritalStatus string religion string city }
    INTEREST { int id int fromProfileId int toProfileId string status string message }
```

## 7. Deployment

```mermaid
flowchart LR
    G[GitHub repo<br/>Jodi-Matrimony] --> CS[Codespace]
    CS -->|node server.js<br/>PUBLIC_MODE=1| P[Port 3000 forwarded, Public]
    P --> U[Students anywhere]
```

| Choice | Reason |
| --- | --- |
| No dependencies | Nothing to install, so it starts in a second |
| One process, one file | Students can read the whole server |
| In-memory plus saved file | Fast, simple, survives restarts |
| Opaque token in a server map | Teaches the header flow without JWT decoding |
| SSE, not WebSocket | One-way live updates need only plain HTTP |

## 8. Files

```
server.js                     API and static file server
public/index.html             app and Inspector
smoke-test.js                 66 live checks
rest-assured-tests/           Maven sample tests
docs/01-schemas/              JSON Schema files (payload fields)
docs/02-traits/traits.raml    reusable traits
docs/03-api-spec/*.yaml       OpenAPI contract (headers, status codes)
docs/04..07                   APD, ATD, architecture, features
```
