# QuickGPT

QuickGPT is a full-stack MERN AI assistant that supports text chat, generated images, offline landscape sketches, prompt templates, chat history, community image sharing, credit-based usage, and optional payments.

[Open QuickGPT on Render](https://quickgpt-ev39.onrender.com) · [System design, database diagram and checkout sequence](SYSTEM_DESIGN.md) · [Readiness](https://quickgpt-ev39.onrender.com/healthz)

Express serves React and the API on one origin. Text can use Gemini, OpenAI or a local Qwen model. ImageKit creates images and Sketch renders landscapes on the server. Razorpay test checkout uses INR. Stripe test checkout and local practice credits remain alternatives.

**Render setup** — From the repository root, build with `npm run render-build` and start with `npm start`. Use the [configuration checklist](SYSTEM_DESIGN.md#render-configuration-and-diagnostics) for hosted environment values and webhook setup. Keep actual keys out of Git.

## Table of contents

- [Project overview](#project-overview)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Folder structure](#folder-structure)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Available scripts](#available-scripts)
- [API overview](#api-overview)
- [Data model](#data-model)
- [Testing](#testing)
- [Security](#security)
- [Performance and reliability](#performance-and-reliability)
- [Interview preparation](#interview-preparation)
- [Known limitations and future improvements](#known-limitations-and-future-improvements)
- [Troubleshooting](#troubleshooting)

## Project overview

QuickGPT demonstrates an end-to-end AI web application rather than a static frontend demo.

A typical text request follows this path:

1. A React component collects and validates the prompt.
2. `AppContext` sends it to `/api/chats/:id/messages`.
3. Express validates the authenticated user, mode, prompt length, credit balance, and active-request state.
4. Text uses Gemini, OpenAI or the local Qwen model.
5. The server returns the completed chat and updated credit balance.
6. React updates context state and renders the new message.
7. MongoDB stores the user, chat, messages, images, and payment redemption IDs.

## Features

### Chat

- User registration and login
- Multiple named chat threads
- Persistent chat history in MongoDB
- Search for chats
- Pin, rename, export, and delete chats
- Prompt character limits
- Enter to send and Shift+Enter for a new line
- Stop/cancel a pending request
- Markdown rendering, fenced code blocks, and syntax highlighting
- Light and dark themes
- Responsive desktop and mobile sidebar

### AI modes

- **Text:** Uses Gemini or OpenAI when configured, otherwise local Qwen2.5 0.5B GGUF.
- **Image:** Detects direct image requests or uses ImageKit explicitly.
- **Sketch:** Generates deterministic offline SVG/WEBP landscape illustrations using prompt keywords and hashes.
- **Prompt library:** Provides categorized starter prompts for writing, code, exploration, learning, and image creation.

### Credits

- Each new account begins with 20 credits.
- Text generation costs 1 credit.
- Image and sketch generation cost 2 credits.
- Failed generation does not charge the user.
- Credit checks are followed by an atomic MongoDB balance update.
- Community and local image sharing
- Razorpay test checkout with signed verification, optional webhooks and delayed capture handling
- Optional Stripe test checkout for credit packs
- Free practice packs only in the local configuration

### User interface

The client includes a login page, responsive workspace, chat composer, sidebar, prompt library, community gallery, image viewer, credits page, loading state, toast notifications, dialogs, and dark/light theme support.

## Technology stack

### Frontend

| Technology | Purpose |
| --- | --- |
| React 19 | Component-based user interface |
| React Router | Client-side routes |
| React Context | Shared application/session state |
| Vite | Development server and production bundling |
| Tailwind CSS 4 | Utility classes |
| Lucide React | Interface icons |
| React Markdown | Markdown chat rendering |
| Remark GFM | Tables and GitHub-style Markdown |
| Rehype Highlight | Code highlighting |
| Moment.js | Date and time formatting in the application |
| Outfit font | Application typography |

### Backend

| Technology | Purpose |
| --- | --- |
| Node.js | Runtime |
| Express 5 | REST API and static file server |
| MongoDB | Persistent database |
| Mongoose 9 | Schemas, validation, and data access |
| bcryptjs | Password hashing |
| JSON Web Token | Stateless authenticated sessions |
| HTTP-only cookies | Browser session delivery |
| express-rate-limit | Login and registration throttling |
| node-llama-cpp | Local Qwen model execution |
| OpenAI SDK | Gemini compatibility and direct OpenAI chat |
| ImageKit SDK | Image generation delivery and optional upload |
| Sharp | Image conversion and local illustration rendering |
| Stripe SDK | Test payment checkout and webhook processing |

## Architecture

See the [runtime, data model and Razorpay flow](SYSTEM_DESIGN.md) for the complete deployment design.

```text
Browser
  |
  | HTTP /api requests + HTTP-only session cookie
  v
Express application
  |-- Authentication and authorization
  |-- Host/origin and JSON validation
  |-- Chat route orchestration
  |-- Credit billing
  |-- Razorpay and Stripe webhook handling
  |
  +--> MongoDB
  |      |-- Users
  |      |-- Chats
  |      |-- Messages
  |      |-- Images
  |      |-- JWT signing setting
  |      `-- Redeemed checkout IDs and Razorpay orders
  |
  +--> Local Qwen GGUF model
  +--> Gemini or OpenAI API
  +--> ImageKit API
  `--> Razorpay or Stripe API
```

Development and production use the same Express entry point:

- `npm run dev` starts Vite middleware inside Express.
- `npm start` serves the compiled `Client/dist` directory.
- Development uses localhost port `5173` by default. Render supplies its own port.

The frontend is not an independent deployed application in this setup. Relative `/api` requests prevent the need for a separate frontend API base URL in local development.

## Folder structure

```text
QuickGPT/
|-- .vscode/
|   `-- tasks.json                 # VS Code run and test tasks
|-- Client/
|   |-- public/                    # Public static assets
|   |-- src/
|   |   |-- assets/                # Logos, icons, and gallery images
|   |   |-- components/
|   |   |   |-- ChatBox.jsx        # Composer and fresh-chat layout
|   |   |   |-- ImageKitSetup.jsx  # Per-user ImageKit setup
|   |   |   |-- Landscape.jsx      # Welcome/login landscape artwork
|   |   |   |-- Message.jsx        # Chat message rendering
|   |   |   |-- Modal.jsx          # Reusable native dialog
|   |   |   |-- PictureViewer.jsx  # Enlarged image viewer
|   |   |   |-- Prompts.jsx        # Starter prompts and library
|   |   |   |-- RichText.jsx       # Markdown renderer
|   |   |   `-- Sidebar.jsx        # Navigation and chat management
|   |   |-- context/
|   |   |   |-- AppContext.jsx     # Session, chat, theme, and draft state
|   |   |   `-- useAppContext.js   # Context hook and fetch wrapper
|   |   |-- pages/
|   |   |   |-- Community.jsx      # Community/gallery page
|   |   |   |-- Credits.jsx        # Credit packs and checkout
|   |   |   |-- Loading.jsx        # Startup/loading state
|   |   |   `-- Login.jsx          # Login and registration
|   |   |-- App.jsx                # Workspace routes and layout
|   |   |-- features.js            # Prompt data and chat utilities
|   |   |-- imagePrompt.js         # Image prompt detection
|   |   |-- index.css              # Global and component styles
|   |   |-- main.jsx               # React entry point
|   |   |-- scenery.css            # Landscape visual styles
|   |   `-- details.css            # Messages, dialogs, gallery, and markdown styles
|   |-- dev.js                     # Vite middleware setup
|   |-- index.html
|   |-- package.json
|   `-- vite.config.js
|-- Server/
|   |-- test/
|   |   `-- api.test.js            # Integration tests on an isolated database
|   |-- app.js                     # Express routes and request orchestration
|   |-- auth.js                    # Registration, login, cookies, and JWT auth
|   |-- razorpay.js                # Order creation, verification, webhook and settlement
|   |-- credits.js                 # Credit packs, Stripe checkout, and fulfillment
|   |-- database.js                # Mongoose models and database connection
|   |-- download-model.js          # Downloads and verifies the local GGUF model
|   |-- errors.js                  # Validation and centralized error handling
|   |-- imagekit.js                # ImageKit signing, generation, and upload
|   |-- index.js                   # Server entry point
|   |-- local-art.js               # Deterministic offline sketch generation
|   |-- paths.js                   # Local model path
|   |-- providers.js               # Gemini, OpenAI and local Qwen selection
|   `-- .env.example               # Environment variable template
|-- package.json                   # Root scripts
`-- README.md
```

## Installation

### Prerequisites

- Windows or another environment supported by Node.js and MongoDB
- Node.js 22.13 or newer
- npm
- A running MongoDB server
- Internet access for the initial model download or optional cloud providers
- At least approximately 491 MB of free disk space for the local text model

Verify Node.js:

```powershell
node --version
npm --version
```

### Option 1: Install everything automatically

Run from the project root:

```powershell
npm run setup
```

This:

1. Installs the client dependencies.
2. Installs the server dependencies.
3. Downloads the Qwen GGUF model when it is absent.
4. Verifies the model with SHA-256.

### Option 2: Install manually

```powershell
npm --prefix Client ci
npm --prefix Server ci
npm run model
```

### Start MongoDB

The default connection is:

```text
mongodb://127.0.0.1:27017/quickgpt_local
```

On Windows, make sure the `MongoDB` service is running. You can check it in the Services application or with MongoDB Community tools.

### Start QuickGPT

From the project root:

```powershell
npm run dev
```

Open:

```text
http://localhost:5173
```

The server handles an existing running instance gracefully. If the port is already occupied, stop the original process or set a different `PORT`.

### VS Code

Open the `QuickGPT` folder in VS Code, then use:

- `Terminal -> Run Task -> QuickGPT: Start localhost`
- `Terminal -> Run Task -> QuickGPT: Test API`

## Configuration

Copy the example file or create one of the supported environment files:

```text
Server/.env
%LOCALAPPDATA%\QuickGPT\.env
```

The server loads the local app-data environment file first and `Server/.env` second.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/quickgpt_local
PORT=5173

JWT_SECRET=

GEMINI_API_KEY=
GEMINI_MODEL=

IMAGEKIT_URL_ENDPOINT=
IMAGEKIT_PRIVATE_KEY=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

Do not commit real API keys or secrets.

### Configuration reference

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | On Render | MongoDB connection string. Default: `mongodb://127.0.0.1:27017/quickgpt_local` |
| `PORT` | No | Server and client port. Default: `5173` |
| `JWT_SECRET` | No | Signs session JWTs. When omitted, QuickGPT creates and persists a random key in MongoDB |
| `GEMINI_API_KEY` | No | Enables Gemini text mode |
| `GEMINI_MODEL` | No | Gemini model name; falls back to `gemini-helium` |
| `IMAGEKIT_URL_ENDPOINT` | No | Server-managed ImageKit endpoint available to all users |
| `IMAGEKIT_PRIVATE_KEY` | No | Enables signed ImageKit URLs and private Media Library uploads |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional | Use OpenAI as primary or Gemini backup |
| `PAYMENT_GATEWAY`, `RAZORPAY_MODE` | For Razorpay | Set to `razorpay` and `test` respectively |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | For Razorpay | A matching pair of test credentials |
| `RAZORPAY_WEBHOOK_SECRET` | Recommended | Separate signing key for payment capture events |
| `STRIPE_SECRET_KEY` | No | Stripe test secret key beginning with `sk_test_`; live keys are rejected |
| `STRIPE_WEBHOOK_SECRET` | No | Verifies signed Stripe webhook events |

### Text providers

Gemini takes priority when configured. OpenAI can run on its own or as a fallback. With neither configured, Qwen needs a downloaded model.

The local model:

- Uses the GGUF file under `%LOCALAPPDATA%\QuickGPT` on Windows
- Runs with CPU-only settings
- Uses a 4096-token context window
- Limits local prompts to 2,400 characters
- Sends up to the latest six text messages as chat history
- Generates up to 512 response tokens

For Gemini:

- The app sends up to 16 recent text messages plus the system instruction and current prompt.
- The server exposes Gemini as the provider name.
- Google API limits and account quota still apply.

### ImageKit

An account can enter a public ImageKit URL endpoint in the **Image** composer. The endpoint must match:

```text
https://ik.imagekit.io/<account-id>
```

Server-managed `IMAGEKIT_URL_ENDPOINT` and `IMAGEKIT_PRIVATE_KEY` take priority over per-user settings.

Generated images are:

1. Requested through ImageKit's prompt transformation URL.
2. Polled until the intermediate generation is complete.
3. Converted to WEBP with Sharp.
4. Stored in MongoDB.
5. Optionally uploaded to ImageKit's private Media Library.
6. Served through a protected `/api/images/:id` route.

### Stripe

Stripe is an alternative gateway. Practice packs are limited to local development without configured payments.

With a test key, QuickGPT creates a Stripe Checkout session. The server verifies:

- The application metadata
- A valid plan
- The authenticated user
- Test-only mode
- The expected amount and currency
- `payment_status === "paid"`
- A unique Stripe checkout session ID

Repeated Stripe confirmations cannot grant credits twice because the redeemed session ID is recorded with a MongoDB update.

## Usage

### Create an account

1. Open `http://localhost:5173`.
2. Choose **Create account**.
3. Enter a name, email, and password of at least eight characters.
4. QuickGPT creates a first empty chat and grants 20 credits.

Passwords are never returned from MongoDB and are hashed with bcrypt using cost factor 12.

### Start text chat

1. Select **Text**.
2. Enter a prompt.
3. Press Enter or click the send button.
4. Use Shift+Enter to add a line break.
5. Text requests cost one credit.

Example:

```text
Explain REST APIs using a restaurant analogy and provide a practical JSON example.
```

### Generate an image

1. Select **Image**.
2. Configure an ImageKit endpoint if it is not server-managed.
3. Enter a description.
4. Optionally publish the image to the community gallery.
5. Select Send.

Direct prompts such as these are also detected automatically:

```text
Create an image of a cricket player
Generate a poster for a coffee shop
Draw me a moonlit forest
/image a red sports car
```

Image requests cost two credits.

### Create a local sketch

1. Select **Sketch**.
2. Describe a supported landscape.

Examples:

```text
A moonlit ocean
Green pine forest at sunrise
Rolling desert dunes at sunset
A neon city skyline
```

Sketch generation runs locally and does not require ImageKit or an external API.

### Manage chats

- Use the sidebar search box to find chat titles or message text.
- Pin important conversations.
- Rename a chat through its options menu.
- Export a conversation as Markdown.
- Delete a chat and its associated image records.
- Press `Ctrl+K` to focus search.

### Community gallery

Check **Publish generated image to community** before sending an image. The gallery exposes only:

- Published images
- Images owned by the currently authenticated user

The image endpoint does not expose other users' private images.

### Credits

Open the credit balance in the top-right corner to view available packs. In local mode, packs are practice credits and can be added directly.

## Available scripts

Run root scripts from `QuickGPT/`:

| Command | Purpose |
| --- | --- |
| `npm run setup` | Install client/server packages and download the local model |
| `npm run dev` | Start Express with Vite development middleware |
| `npm start` | Serve the production build |
| `npm run build` | Build the React client |
| `npm run lint` | Run ESLint on the client |
| `npm test` | Run Node API integration tests |
| `npm run model` | Download or verify the local GGUF model |

Run client-only scripts from `Client/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the server entry with Vite middleware |
| `npm run build` | Create `Client/dist` |
| `npm run lint` | Lint React source |
| `npm run preview` | Start the Vite preview server |

Run server-only scripts from `Server/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the server in development mode |
| `npm start` | Start the server in production mode |

## API overview

All application API routes begin with `/api`.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Register a user and create a session |
| POST | `/api/auth/login` | Authenticate and create a session |
| POST | `/api/auth/logout` | Clear the session cookie |
| GET | `/api/session` | Get the current user, chats, providers, plans, and billing mode |
| POST | `/api/chats` | Create a chat |
| DELETE | `/api/chats/:id` | Delete a chat and its images |
| POST | `/api/chats/:id/messages` | Generate and store a text, image, or sketch response |
| POST | `/api/imagekit` | Save a user's public ImageKit endpoint |
| GET | `/api/community` | List published and community images |
| GET | `/api/images/:id` | Read an owned or published image |
| GET | `/healthz` | Service and MongoDB readiness |
| GET | `/api/credits/balance` | Refresh the signed-in balance |
| POST | `/api/razorpay/webhook` | Verify the signed raw payment capture notification |
| POST | `/api/credits/checkout` | Create an INR order, Stripe session or local grant |
| POST | `/api/credits/verify` | Verify a Razorpay receipt or Stripe test checkout |
| POST | `/api/stripe/webhook` | Process signed Stripe webhook events |

The API returns JSON errors in this shape:

```json
{
  "error": "A human-readable error message"
}
```

## Data model

New accounts are stored in `quickgptusers`. Earlier accounts remain in `users` and continue to use their existing chat history and credit balance. See [account compatibility](SYSTEM_DESIGN.md#data-model).

### User

- Name
- Normalized email
- Bcrypt password hash
- Optional ImageKit endpoint
- Credits
- Redeemed Stripe session IDs
- Creation and update timestamps

Password and redeemed session fields are excluded by default in Mongoose queries.

### Chat

- User ID
- Chat name
- Ordered message array
- Creation and update timestamps

A compound index on `{ userId: 1, updatedAt: -1 }` supports efficient account chat retrieval.

### Message

- Role: `user` or `assistant`
- Text or image route
- Timestamp
- `isImage`
- `isPublished`
- Provider name

### Picture

- Owner user ID
- Display name
- Chat ID
- Published status
- Binary WEBP data
- Provider
- Optional ImageKit file ID
- Creation and update timestamps

Binary image data is excluded by default and selected only when the image route is requested.

## Testing

Run:

```powershell
npm test
```

The integration test:

- Creates an isolated MongoDB database.
- Starts Express on an ephemeral port.
- Simulates separate browser sessions.
- Tests registration, login, logout, authorization, and duplicate email handling.
- Tests text success and provider failure.
- Tests credit deductions and refunds.
- Tests ImageKit polling and rejected ImageKit responses.
- Tests private and community image access.
- Tests chat deletion.
- Tests local credit addition.
- Tests Stripe fulfillment validation and duplicate redemption.
- Drops the temporary database and disconnects Mongoose after the test.

To add tests, extend `Server/test/api.test.js` or create additional files under `Server/test`. The test runner is Node's built-in `node:test`.

## Security

### Authentication

- Passwords are hashed with bcrypt.
- Sessions use a signed JWT in an HTTP-only cookie.
- JWT lifetime is seven days.
- Cookies use `sameSite=lax` and are scoped to `/api`.
- The server verifies the JWT subject before protected operations.
- API cookie options prevent JavaScript from reading the session token.

### Authorization

- Chats are always queried with `{ _id, userId }`.
- Images are readable only when published or owned by the current user.
- Deleting a chat removes only chat and picture documents owned by that user.
- Stripe fulfillment requires the checkout owner.

### Request protection

- Login and registration are rate-limited.
- POST requests require JSON.
- Origin and host checks use the Render service URL when hosted. Local mode allows localhost and `127.0.0.1`.
- HTTPS sessions use Secure, HttpOnly cookies.
- Request JSON is limited to 48 KB.
- Express hides the `x-powered-by` header.
- Security headers include `X-Content-Type-Options`, `Referrer-Policy`, and `X-Frame-Options`.

### Secret handling

- API keys remain on the server.
- React receives no private ImageKit key or Stripe secret key.
- The example environment file contains no real credentials.
- The JWT signing key can be persisted in MongoDB or supplied through `JWT_SECRET`.

### Billing safety

- Credits are charged only after successful generation.
- A conditional MongoDB update prevents a negative or stale credit deduction.
- The server compensates a credit if a later database save fails.
- Stripe fulfillment checks that the checkout belongs to the expected test plan and user.
- Redeemed Stripe IDs prevent duplicate crediting.

### Remaining hardening opportunities

The hosted demo still needs the following work before wider production use.

- HTTPS and secure cookies
- CSRF protection or stronger origin controls
- Helmet security middleware
- Centralized structured logging
- Secrets manager integration
- Refresh token rotation or server-side sessions
- MongoDB replica transactions if using distributed operations
- Provider retries, queues, and circuit breakers
- Object storage for images instead of MongoDB binary fields
- Abuse prevention beyond authentication rate limiting

## Performance and reliability

### Frontend

- React Context avoids prop drilling for the workspace state.
- Derived chat state keeps sidebar names and pins in browser local storage.
- Conversation rendering is limited to the selected chat.
- AbortController cancels client fetches when the user stops a response.
- Native dialog elements provide modal behavior.
- CSS uses responsive breakpoints and `dvh` units for mobile browser layouts.
- Vite provides fast development refresh and production bundling.

### Backend

- Mongoose indexes chat records by owner and update time.
- MongoDB stores binary images but excludes them from normal list queries.
- Express maintains a one-generation-per-user `active` set.
- Provider work uses a 150-second combined timeout/abort signal.
- A disconnect aborts active generation.
- ImageKit polls with bounded attempts.
- Gemini and ImageKit retries use provider SDK or explicit logic.

### Local model

The Qwen model is loaded only for a text request and is released in `finally` after generation. This avoids loading it for every server startup, but repeated requests pay model loading costs.

## Interview preparation

These are concise defense answers for the topics most likely to come up in a technical interview.

### 1. What is QuickGPT?

"QuickGPT is a full-stack MERN application for text and image generation. React and React Router form the client; Express defines the REST API; MongoDB and Mongoose store users, chats, messages, pictures, billing state, and configuration. It supports Qwen, Gemini, OpenAI, ImageKit, sketches, authentication and credit packs with Razorpay or Stripe test checkout."

### 2. Why did you choose MERN?

"JavaScript is used across the frontend and backend, React provides a component model, Express is lightweight for REST routes, and MongoDB fits document-shaped chats and embedded message records. Mongoose provides schemas and validation. MongoDB is not relational; it is useful here because chats and their message arrays are read together."

### 3. How does the frontend communicate with the backend?

"The client fetches relative `/api` endpoints using a shared `api` wrapper. The wrapper sets JSON headers and parses response errors. The server sets an HTTP-only session cookie, so the frontend does not manually store or send a JWT."

### 4. Why did you use React Context?

"The workspace needs to share the session, selected chat, sidebar state, pending request, theme, credits, and notices across many components. Context removes the need to pass those values through every intermediate component. Local component state is still used for UI details such as dialogs and form fields."

### 5. What happens when a user sends a message?

"The client adds a pending user message. Express validates the chat and mode, checks credits and an active-request lock, calls the selected provider, saves generated binary data or text into MongoDB, subtracts credits, adds the question and answer to the chat, and returns the updated chat and balance. The client updates session state only after a successful response."

### 6. How does authentication work?

"On registration or login, bcrypt validates or creates the password. The server signs a JWT containing the user ID and sets it in an HTTP-only, same-site cookie for seven days. Protected middleware verifies the JWT and loads the current user. Session middleware returns `user: null` for `/api/session` when no valid session exists."

### 7. Why use bcrypt instead of encryption?

"Passwords are credentials, not recoverable data. Bcrypt is a one-way adaptive password hash that makes brute-force and precomputed lookup attacks more expensive. It is not the same operation as encryption, which can be reversed."

### 8. Why HTTP-only cookies instead of localStorage?

"An HTTP-only cookie prevents JavaScript from reading the session token. QuickGPT also uses `sameSite=lax`. The browser sends it automatically to API paths. This reduces exposure to cross-site scripting attacks, although CSRF protections would still be required for an internet-facing deployment."

### 9. How do you prevent one user from reading another user's chat?

"Chat queries contain both the chat ID and authenticated `req.user.id`. A delete or message operation cannot use a chat owned by another user. Message and community image routes also verify ownership or publishing status."

### 10. How are passwords and API keys protected?

"Passwords are bcrypt-hashed and excluded from default Mongoose queries. Private provider keys stay in server environment variables and are never sent to React. Public ImageKit URLs are stored per account."

### 11. How does text provider selection work?

"The provider module checks `GEMINI_API_KEY`. If it exists, it creates an OpenAI-compatible Gemini client. OpenAI can serve as a fallback or a standalone provider. With neither configured, `node-llama-cpp` loads the local GGUF model."

### 12. How do you manage chat context?

"For Gemini, QuickGPT sends a system instruction and up to 16 recent text messages. For the local model, it creates a chat session and sends the latest six text messages, limiting message content for memory safety. The 4096-context setting also limits how much text can be retained."

### 13. What tradeoffs exist in the local model?

"The local Qwen model works without an API key and keeps inference local, but it is CPU-only, slower, smaller, and less capable than hosted models. It also incurs model loading and memory costs. Gemini provides better quality at an external API cost."

### 14. How does image prompt detection work?

"A regular expression recognizes direct image verbs such as generate, create, draw, or `/image`. If recognized, the request is routed to image generation. Questions about existing images remain text chat. Explicit Image mode also forces image generation."

### 15. How does generated-image storage work?

"ImageKit can return an intermediate response before the final image. QuickGPT polls a bounded number of times, verifies the content type, converts data to WEBP with Sharp, saves a buffer in MongoDB, and exposes it through an image route. The route checks ownership or publication."

### 16. How does offline sketch generation work?

"The sketch service hashes the prompt, uses deterministic seeded randomness, recognizes keywords such as ocean, forest, desert, city, night, and sunrise, and builds SVG shapes. Sharp rasterizes the SVG to WEBP. It is deterministic for each prompt and requires no external API."

### 17. How are credits calculated?

"Text generation costs one credit and image or sketch generation costs two. The server checks the minimum balance and validates an active generation lock before work begins."

### 18. How do you prevent charging for failed requests?

"Generation happens before the credit deduction. If generation fails, no credit update occurs. After successful generation, the server deducts credits with a conditional atomic update. If a later database save fails, it refunds the credits and deletes a saved picture."

### 19. What happens if the credit balance changes during a request?

"The MongoDB update includes `{ credits: { $gte: cost } }`. Only one update with sufficient credits can subtract the cost. It returns the updated user balance and prevents a negative balance."

### 20. Why might a database transaction be needed?

"A transaction would atomically save the chat, picture, and credit update in MongoDB deployments that support it. QuickGPT avoids a transaction because standalone local MongoDB is used and instead performs compensation logic. The compensation is sufficient for this local design but would need review for distributed failures."

### 21. How does Stripe fulfillment prevent duplicate crediting?

"A Stripe checkout adds metadata containing the app name, plan ID, and user ID. Verification checks the checkout's plan, amount, mode, status, currency, and owner. A MongoDB update only adds credits if the Stripe session ID is not already in `redeemed`. This makes repeated confirmations idempotent."

### 22. How does Express route middleware work here?

"The app applies host checks and security headers globally, mounts `/api`, verifies Stripe webhook bodies before JSON parsing, applies JSON/origin policies, parses JSON and cookies, and then runs authentication middleware. The route handler performs domain validation and the final error middleware creates a consistent API response."

### 23. How does the app handle errors?

"The server has custom `check()` validation errors that carry HTTP status codes. A centralized error middleware converts expected errors into JSON and hides unexpected error details. The frontend shared API helper converts failed responses into an `Error` that components display through local error fields or toast notifications."

### 24. How does cancellation work?

"The client creates an `AbortController` and passes its signal to fetch. The stop button aborts that request. The server combines a 150-second timeout with the cancellation signal. It stops active provider work and releases the per-user active lock."

### 25. How does Mongoose differ from the MongoDB driver?

"The MongoDB driver provides low-level database operations. Mongoose adds schemas, model definitions, middleware, casting, validation, indexes, and helper methods. QuickGPT uses Mongoose for maintainability and explicit data contracts."

### 26. Why are chats stored as embedded messages?

"A chat and its recent messages are normally read together. Embedding avoids a join and makes the active chat document easy to save. The tradeoff is MongoDB's 16 MB document limit and possible document growth for extremely large histories."

### 27. How would you scale QuickGPT?

"I would separate provider jobs into a queue, add worker processes, use Redis for active-request locks and rate limiting, move images to object storage, store chat chunks or paginated messages separately, add MongoDB replica sets, use managed secrets, and deploy behind HTTPS with horizontal Express instances. Provider calls should be asynchronous and streamed where possible."

### 28. How would you improve streaming responses?

"For Gemini, I would use streaming chat completions and write server-sent events or WebSocket chunks. The client would append each chunk incrementally, and MongoDB would persist the completed response. Cancellation would reuse an AbortController and server-side signal."

### 29. How did you test it?

"Node's built-in test runner starts QuickGPT on an ephemeral port and uses an isolated database. Injected provider implementations simulate success and failure. HTTP fetches maintain browser cookies to verify authorization, image privacy, chat ownership, credit updates, and Stripe idempotency."

### 30. What are the main limitations?

"The Render demo stores binary images in MongoDB, has no streaming responses, uses a simple in-memory active-request lock, and lacks distributed session storage and full production hardening."

### 31. Why not use Redux?

"For this application, React Context is enough because the shared state is moderate and component-local state fits forms and dialogs. Redux would add actions, reducers, dev tooling, and boilerplate without solving a more complex state synchronization problem."

### 32. How does React rendering work conceptually?

"React components return UI descriptions. State updates schedule a render. React updates the virtual representation and applies only required DOM changes. Context state changes cause consumers to rerender. Event handlers collect input and call API functions."

### 33. What is useEffect used for?

"In QuickGPT, it loads session state, synchronizes the theme, clears notifications, manages browser storage preferences, sets chat scrolling behavior, and cleans up event listeners. It is for effects outside the render result."

### 34. What happens when the JWT expires?

"JWT verification fails and middleware rejects protected API calls. The client shared API wrapper converts status 401 to `session-expired`, clearing the session and returning the login UI."

### 35. How would you defend the billing implementation?

"I would explain that provider generation occurs before billing, deductions use a conditional atomic update, Stripe session IDs are uniquely redeemed, and compensation exists for later save failures. I would also admit that a real distributed system should use transactions or a ledger service for stronger guarantees."

### 36. How do you prevent duplicate Razorpay credits?

The server stores the price, owner and credit amount against the provider order. Both browser verification and signed webhooks fetch the payment. Settlement requires a matching captured INR payment without refunds. The user update adds credits only when the redemption token for this order is absent. [The concurrency test](Server/test/razorpay.test.js) runs two confirmations and two webhook deliveries at once and checks that only one grant occurred.

### 37. How did AI assist development?

The project builds on [GreatStack's tutorial](https://youtu.be/YEPH-DWnDPE). AI coding assistance helped implement, debug, test and document the application. The deployed product integrates pretrained models. A useful interview demonstration is to trace the cricket image request through the shared intent helper and the credit checks, then show how the test suite simulates provider failure.

## Known limitations and future improvements

- Add response streaming
- Paginate long chat histories
- Move binary images to S3-compatible storage
- Add Redis-backed rate limits and request locks
- Add production CSRF and security middleware
- Add OAuth or password reset
- Add browser push or server-sent notifications
- Add observability and provider usage metrics
- Add E2E browser tests
- Add CI/CD and environment-specific configuration
- Use a job queue for image and model requests
- Replace browser-only theme/chat preferences with synchronized account preferences
- Add stricter schema and client test coverage

## Troubleshooting

### MongoDB is unavailable

Symptom:

```text
Check that the local MongoDB service is running and MONGODB_URI is correct.
```

Actions:

- Confirm MongoDB is installed.
- Start the MongoDB Windows service.
- Verify `MONGODB_URI`.
- Confirm `127.0.0.1:27017` is reachable.

### The local model is missing

```powershell
npm run model
```

Do not rename or reuse a model file with the wrong SHA-256 digest.

### The port is busy

Set another port in `Server/.env`:

```dotenv
PORT=5180
```

Then open `http://localhost:5180`.

### Image generation fails

- Verify the ImageKit endpoint.
- Verify ImageKit AI generation permissions.
- Check the ImageKit quota.
- Check private-key signing settings.
- Confirm the server can reach ImageKit.

### Gemini does not appear as a provider

Check that `GEMINI_API_KEY` is present in the environment file that the server loads, then restart QuickGPT.

### Stripe checkout is rejected

- Use an `sk_test_...` key.
- Use test card details.
- Start from the Credits page.
- Check webhook signing only if the webhook is enabled.

### Browser shows a loading or connection error

- Confirm `npm run dev` or `npm start` is running.
- Open `http://localhost:5173` rather than a stale host.
- Review backend errors in the server terminal.
- Clear cookies if the session state is invalid.

