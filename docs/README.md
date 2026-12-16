# Jodi Matrimony API Lab: documents

| # | Document | Answers the question |
| --- | --- | --- |
| 1 | `01-schemas/` | What fields can a request or response have, and what are the rules for each field? (JSON Schema, 16 files) |
| 2 | `02-traits/traits.raml` | Which behaviours do many endpoints share (secured, paged, sortable, searchable, owner only)? |
| 3 | `03-api-spec/matrimony-api.yaml` | Which headers are valid, and which status code comes back when they are right or wrong? (OpenAPI 3) |
| 4 | `04-APD-API-Product-Design.md` | What is the API for and what must it do? |
| 5 | `05-ATD-API-Technical-Design.md` | How is it built and how does it behave? |
| 6 | `06-Architecture.md` | How do the parts fit together? |
| 7 | `07-Features.md` | What features does the whole application have? |

## How the schema, the YAML and the traits fit together

- **Schema** describes the payload: each field, its type, length, allowed values and whether it is required.
- **YAML (OpenAPI)** describes the call: the URL, method, headers, query parameters, and every response code. It points to the schema for the body.
- **Traits (RAML)** are reusable pieces of the call description. For example, `secured` adds the `Authorization` header and the 401 response, so each endpoint does not repeat it.

One correction to the way it was put: the schema does not decide header errors. The YAML says which headers are required and which code you get when they are missing or wrong. The schema only checks the JSON body.

## Verified

- All response bodies tested were checked against the schemas using real server calls.
- The OpenAPI file parses and all its `$ref` links resolve.
- `traits.raml` parses as YAML. It has not been run through a RAML tool.
