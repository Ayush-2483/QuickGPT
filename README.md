# QuickGPT

A local MERN chat app based on [GreatStack’s QuickGPT tutorial](https://youtu.be/YEPH-DWnDPE). The React interface and Express API share one loopback port. The app has no deployment step.

## Run in VS Code

Open the **QuickGPT** folder and use **Terminal → Run Task → QuickGPT: Start localhost**. You can also run this command from the project root.

```powershell
npm.cmd run dev
```

Open [http://localhost:5173](http://localhost:5173) and choose **Create account**. Use a new password for this local app. There is no email verification. Sign in again using the same browser address. Stop the server with **Ctrl+C** in its terminal. React updates as you edit. Restart after changing the backend or its configuration.

The project uses Node.js 22.13+ and the installed MongoDB service. If the database is unavailable, check the **MongoDB** service in Windows Services. By default the database is `quickgpt_local` on `127.0.0.1:27017`.

## Try the app

- Each account starts with **20 credits**. Ask “What is an API?” for one credit. Shift+Enter inserts a new line. The square button stops a pending reply.
- Select **Image** or type “Create an image of a boy playing cricket”. Connect ImageKit once using your public URL endpoint. Sending a prompt uses your ImageKit account quota. QuickGPT charges two local credits only for a successful result.
- **Sketch** makes offline landscape illustrations. Try “A moonlit ocean” or “Green pine forest at sunrise”.
- Check **Publish generated image to community** to share the image and your display name with other accounts in this local database. The gallery also shows the original GreatStack sample images. Deleting a chat removes its messages and gallery entries from QuickGPT.
- In **Credits**, add free practice credits or use an optional Stripe test checkout. The Basic, Pro and Premium prices are examples. There are no live payments.

## ImageKit setup

1. Open the [ImageKit dashboard](https://imagekit.io/dashboard) and copy your URL endpoint. It looks like `https://ik.imagekit.io/your_ID`.
2. Choose **Image** in QuickGPT, paste the public endpoint, and select **Save endpoint**. This saves the address for your account in local MongoDB. Never enter an API key in the browser.
3. Enter a description or choose **Try with ImageKit** under an earlier text request. Check your prompt and press Send. QuickGPT sends the image description to ImageKit and saves the result in local MongoDB.

If your account requires signed URLs, set both `IMAGEKIT_URL_ENDPOINT` and `IMAGEKIT_PRIVATE_KEY` on the server and restart. These settings take priority for all users of that server. Signing uses the ImageKit SDK. The server also attempts a private Media Library upload with that key. If upload fails after generation, QuickGPT keeps your local copy and displays a warning. You can check [ImageKit’s generation settings and limits](https://imagekit.io/docs/ai-transformations).

## Models and optional services

The default chat model is [Qwen2.5 0.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF), a small CPU model. It can make mistakes and may take several seconds per reply. It loads on demand from `%LOCALAPPDATA%\QuickGPT` on Windows. The download script verifies the file against its SHA-256 digest. The local model uses the latest few turns as context.

Local text and Sketch mode work offline. To use the providers in the video, copy only the desired settings from [Server/.env.example](Server/.env.example) into `%LOCALAPPDATA%\QuickGPT\.env` on Windows and restart. The server also supports `Server/.env`. Prefer the local cache location if your Desktop syncs with OneDrive. Keep real keys out of Git and the React client.

| Setting | Effect |
| --- | --- |
| `GEMINI_API_KEY`, optional `GEMINI_MODEL` | Sends text prompts and recent text history to [Gemini via the OpenAI SDK](https://ai.google.dev/gemini-api/docs/openai). Select a model available to your account. |
| `IMAGEKIT_URL_ENDPOINT` and `IMAGEKIT_PRIVATE_KEY` | Sends image prompts to [ImageKit](https://imagekit.io/docs/ai-transformations). The private key enables signing and a private Media Library upload. Deleting a chat only removes the app’s local copy. |
| `STRIPE_SECRET_KEY` | Accepts an `sk_test_` key only. After [Stripe Checkout](https://docs.stripe.com/checkout/fulfillment), the server verifies the paid test session before adding credits. Leave blank for free local packs. |
| `STRIPE_WEBHOOK_SECRET` | Optional signing secret for Stripe CLI events forwarded to `http://localhost:5173/api/stripe/webhook`. Repeated confirmations credit a checkout only once. |
| `MONGODB_URI`, `PORT`, `JWT_SECRET` | Override the database, port or signing key. By default a random signing key is created in the local database. |

Optional providers may use their own account quotas. Image mode always uses ImageKit. Text uses Qwen locally unless Gemini is configured.

## Development

| Command from QuickGPT | Purpose |
| --- | --- |
| `npm run dev` | Start Express and Vite on localhost. |
| `npm run lint` | Check the React source. |
| `npm test` | Run API integration tests. They use a temporary local database and simulate text replies and payments. |
| `npm run build` then `npm start` | Build the client and serve the compiled app locally. Stop the dev server first. |
| `npm run model` | Fetch or verify the 491 MB model. |
| `npm run setup` | Install both packages and verify the model on a fresh checkout. |

The client lives in **Client/src**. Start with `App.jsx` and `context/AppContext.jsx`. The server entry is `Server/index.js`. Routes are in `Server/app.js`, provider setup in `Server/providers.js`, and Mongoose schemas in `Server/database.js`. The server pins the build tool’s tar dependency to the patched Node 22 series.
