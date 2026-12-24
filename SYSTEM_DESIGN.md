# QuickGPT system design

[Live service](https://quickgpt-ev39.onrender.com) · [Readiness](https://quickgpt-ev39.onrender.com/healthz) · [Code and interview notes](README.md)

QuickGPT is a single Express service on Render. React and the API share an HTTPS origin. MongoDB holds durable application state. Providers perform text inference, image generation and checkout. The browser never chooses the amount of a credit grant.

## Runtime

```mermaid
flowchart LR
  B["React SPA"] -->|"HTTPS"| R["Render proxy"]
  R --> S["Express on PORT"]
  S --> A["Static Vite build"]
  S --> H["GET /healthz"]
  S -->|"Signed raw JSON"| W["Webhook handlers"]
  S -->|"JSON and cookie"| U["Auth and ownership checks"]
  U --> C["Chats and images"]
  U --> P["Orders and verification"]
  W --> F["Settlement"]
  P --> F
  P --> RP["Razorpay test API"]
  F --> RP
  RP -->|"payment.captured"| R
  F --> M[("MongoDB")]
  U --> M
  C --> M
  C --> T["Gemini or OpenAI"]
  C --> I["ImageKit or SVG + Sharp"]
  C --> Q["Optional CPU Qwen"]
```

| Boundary | Rule |
| --- | --- |
| Browser | Holds transient drafts and request state. Browser storage keeps theme, pins, custom titles and favorites. The HttpOnly session cookie is sent under `/api`. |
| Render and Express | Render terminates HTTPS. [Server entry](Server/index.js) listens on the assigned port. [Middleware](Server/app.js) checks host and origin for the configured domain. The HTTPS cookie is Secure. Local development uses loopback. |
| Database | [Mongoose schemas](Server/database.js) validate users, chats and pictures. Queries scope private records to the authenticated user. The recent-chat index uses owner and descending update time. |
| External services | Text prompts and selected text history go to configured AI services. ImageKit receives the image description. Sketch runs on the server. Checkout exposes the Razorpay public key ID to the widget. API secrets and webhook secrets stay server-side. |

## Data model

```mermaid
erDiagram
  USER ||--o{ CHAT : owns
  CHAT ||--o{ MESSAGE : embeds
  CHAT ||--o{ PICTURE : contains
  USER ||--o{ PICTURE : creates
  USER ||--o{ QUICKGPT_ORDER : places
  USER {
    ObjectId id PK
    string email UK
    string passwordHash
    number credits
    array redeemed
  }
  CHAT {
    ObjectId id PK
    ObjectId userId FK
    string name
    date updatedAt
  }
  MESSAGE {
    string role
    string content
    boolean isImage
    string provider
  }
  PICTURE {
    ObjectId id PK
    ObjectId chatId FK
    ObjectId userId FK
    boolean published
    binary data
  }
  QUICKGPT_ORDER {
    string razorpayOrderId PK
    ObjectId owner FK
    number amount
    number credits
    string plan
    string mode
  }
```

New registrations use the dedicated `quickgptusers` collection. The previous `users` collection can carry incompatible unique indexes. Login and session lookup resolve both collections and preserve existing account IDs. Email checks cover both. A unique email index protects concurrent registrations in the new collection. Existing credit, picture and order writes use the account's original identity. No legacy indexes are dropped. Do not run two different registration versions concurrently.

This is a logical diagram. MongoDB uses `_id` for primary keys. The hash is held in `User.password`. Messages are embedded in the chat document. An image message points to an authenticated image URL. Binary data is excluded from normal queries. The optional local signing key is a separate Setting record. [QuickGPTOrder](Server/razorpay.js) stores the order ID, owner and a snapshot of the server price and credits at checkout.

## One Razorpay test order

```mermaid
sequenceDiagram
  actor U as User
  participant B as React
  participant S as Express
  participant D as MongoDB
  participant P as Razorpay
  U->>B: Select Basic
  B->>S: POST /api/credits/checkout with planId
  S->>P: Create INR order for 9900 paise
  P-->>S: Order ID
  S->>D: Store order with owner and 100 credits
  S-->>B: Public key ID, order ID, mode and amount
  B->>P: Open test checkout
  par Browser confirmation
    P-->>B: Payment ID and checkout signature
    B->>S: POST /api/credits/verify
    S->>S: Verify owner and signature against stored order
  and Independent webhook
    P->>S: POST /api/razorpay/webhook
    S->>S: Validate signature on original bytes
  end
  S->>P: Fetch payment by ID
  alt Captured, matching, no refund
    S->>D: Conditional credit increment and redemption marker
    D-->>S: Applied once or already redeemed
  else Authorized, awaiting capture
    S-->>B: 202 pending on browser verification
    B->>S: Recheck the same receipt
  else Invalid payment or mismatch
    S-->>B: Error, no credit grant
  end
```

**Why payment retries are safe.** Both paths call the same settlement function. It checks the provider payment ID, order, INR amount, currency, capture and refund state. One user-document write requires the mode and order token to be absent from `redeemed`, then applies `$inc` and `$addToSet` together. A repeat cannot increase the same balance again. The browser rechecks pending authorization twice automatically and supports manual rechecks without creating another order. After a page refresh the in-memory receipt is gone. Configure the webhook for independent recovery.

**Boundaries.** The code rejects already-refunded payments at verification. There is no automatic reversal for refunds issued later. This is a test integration. Production would require reconciliation, durable receipts, refunds, audit history and operational monitoring. See [Razorpay checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/).

## Generation lifecycle

1. The composer chooses Text, Image or Sketch and previews its cost. The API repeats routing and checks session, chat ownership, prompt length, balance and in-process concurrency.
2. [Text providers](Server/providers.js) prefer Gemini when configured. OpenAI can run by itself or handle a temporary error, rate limit or supported key/model configuration failure. A filtered response stops processing. Local Qwen needs its downloaded model. The hosted service should use a configured provider.
3. [ImageKit](Server/imagekit.js) polls the same URL for intermediate results. [Sketch](Server/local-art.js) deterministically draws an SVG. Sharp converts final pixels to WebP.
4. Successful generation leads to a conditional debit, picture write if needed, then chat save. The handler attempts a refund and removes the picture if persistence fails. A crash between writes is a remaining risk.
5. The browser uses the returned balance. Logout cancels a pending send and late results are checked against the session owner.

## Render configuration and diagnostics

Use the root directory of this repository as a [Render web service](https://render.com/docs/web-services). The existing dashboard controls deployment. A Git push only activates a release when the service follows that branch and auto-deploy is enabled.

| Setting | Value |
| --- | --- |
| Build command | `npm run render-build` installs both packages from lockfiles and builds the UI. |
| Start command | `npm start` |
| Health check | `/healthz` returns HTTP 200 with the short commit ID when connected, or 503 when the database connection is unavailable. It does not contact payment or AI providers. |
| Runtime | Node 22.13 or newer. Use Render's assigned `PORT` and `RENDER_EXTERNAL_URL`. |
| Database | `MONGODB_URI` for a reachable database with the intended database name. Set a stable private `JWT_SECRET`. |
| Text | `GEMINI_API_KEY` and `GEMINI_MODEL` or `OPENAI_API_KEY` and `OPENAI_MODEL`. Set both pairs only if fallback to the other provider is intended. |
| Images | A public `IMAGEKIT_URL_ENDPOINT` for the account. Optionally configure the matching `IMAGEKIT_PRIVATE_KEY` for signing and uploads. |
| Razorpay | `PAYMENT_GATEWAY=razorpay`, `RAZORPAY_MODE=test`, `RAZORPAY_ENABLE_LIVE=false` and a matching test `RAZORPAY_KEY_ID` plus `RAZORPAY_KEY_SECRET`. |
| Webhook | In the Razorpay test dashboard select `payment.captured` and the URL `https://quickgpt-ev39.onrender.com/api/razorpay/webhook`. Set the same independent signing secret there and in `RAZORPAY_WEBHOOK_SECRET` on Render. Keep it different from the API secret. |

Use the Render environment editor for values. Never paste secrets into screenshots, the README, client code or a support message. Apply environment changes with a restart or redeploy.

| Symptom | Check |
| --- | --- |
| Old site or HTML at `/healthz` | Compare Render's active deployment and GitHub main commit. Check build logs and the start command. |
| 403 on login | Use the configured HTTPS service domain. Check host and origin configuration for a custom domain. |
| Checkout unavailable | Check selected gateway, test key prefix, mode and presence of the matching secret. Hosted checkout fails closed if unconfigured. |
| Razorpay rejects credentials | Confirm the key pair belongs to the same merchant and mode. Check the safe HTTP status and provider code in Render logs. |
| Payment pending | Check the same payment for capture and webhook delivery. Recheck the receipt or refresh the balance. Do not pay a second time to troubleshoot. |
| Text temporarily unavailable | Check provider quota, access to the selected model and credentials. An upstream limit can affect both providers. |
| Image fails | Verify ImageKit endpoint, AI quota and URL signing. Try a Sketch to isolate storage from the provider. |

## Verification and next steps

Run `npm run lint`, `npm run build` and `npm test` with MongoDB on localhost. [Hosted session](Server/test/render.test.js), [gateway](Server/test/razorpay.test.js), [AI routing](Server/test/providers.test.js) and [end-to-end API](Server/test/api.test.js) tests cover the core behaviors. Payment and cloud AI calls are simulated. A browser test on an actual provider account is a separate verification step.

For multiple instances, move request locks and rate limits to shared storage, introduce an idempotent generation ledger, paginate chat summaries, and move images to private object storage. Measure provider error rates, p95 latency, pending-payment age and duplicate webhook counts before tuning.
