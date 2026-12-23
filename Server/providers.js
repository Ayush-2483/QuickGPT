import { existsSync } from 'node:fs'
import OpenAI from 'openai'
import { imagekitProvider } from './imagekit.js'
import { modelPath } from './paths.js'
import { check } from './errors.js'

const instructions = 'You are QuickGPT, a helpful assistant. Answer the user directly, accurately and concisely. Use Markdown and fenced code blocks when helpful.'
let running = false

async function localText(prompt, history, signal) {
  check(!running, 429, 'The local model is busy. Please try again shortly.')
  check(existsSync(modelPath), 503, 'Run npm run model in the QuickGPT folder to install the local model.')
  check(prompt.length <= 2400, 400, 'Shorten this prompt to 2,400 characters for the local model.')
  running = true
  let model, context
  try {
    const { getLlama, LlamaChatSession } = await import('node-llama-cpp')
    const llama = await getLlama({ gpu: false, build: 'never' })
    model = await llama.loadModel({ modelPath, useMmap: true, loadSignal: signal })
    context = await model.createContext({ contextSize: 4096, threads: 4, batchSize: 128 })
    const session = new LlamaChatSession({ contextSequence: context.getSequence(), systemPrompt: instructions })
    const recent = history.slice(-6).map(msg => msg.role === 'user'
      ? { type: 'user', text: msg.content.slice(0, 500) }
      : { type: 'model', response: [msg.content.slice(0, 650)] })
    session.setChatHistory([{ type: 'system', text: instructions }, ...recent])
    return await session.prompt(prompt, { maxTokens: 512, temperature: 0.35, signal })
  } finally {
    running = false
    await context?.dispose()
    await model?.dispose()
  }
}

export function providers() {
  const { GEMINI_API_KEY, GEMINI_MODEL, IMAGEKIT_URL_ENDPOINT, IMAGEKIT_PRIVATE_KEY } = process.env
  const gemini = GEMINI_API_KEY && new OpenAI({
    apiKey: GEMINI_API_KEY, baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    maxRetries: 0,
    timeout: 30000,
  })
  let retryAt = 0
  return {
    textName: gemini ? 'Gemini' : 'Qwen 0.5B',
    ...imagekitProvider({ endpoint: IMAGEKIT_URL_ENDPOINT, privateKey: IMAGEKIT_PRIVATE_KEY }),
    async text(prompt, messages, signal) {
      const history = messages.filter((msg, i) => !msg.isImage && !messages[i+1]?.isImage)
      if (!gemini) return localText(prompt, history, signal)
      const { setTimeout: sleep } = await import('node:timers/promises')
      const limited = 'Gemini usage limit reached. Try later. No credits used.'
      check(Date.now() >= retryAt, 429, limited)
      for (let attempt = 0; ; attempt++) {
        try {
          const result = await gemini.chat.completions.create({
            model: GEMINI_MODEL || 'gemini-helium',
            messages: [
              { role: 'system', content: instructions },
              ...history.slice(-16).map(({ role, content }) => ({ role, content })),
              { role: 'user', content: prompt },
            ],
          }, { signal })
          return result.choices[0]?.message?.content
        } catch (err) {
          if (signal?.aborted) throw err
          if (attempt < 2 && [500, 502, 503, 504].includes(err.status)) {
            await sleep(1000 * 2 ** attempt + Math.random() * 500, undefined, { signal })
            check(Date.now() >= retryAt, 429, limited)
            continue
          }
          if (err.status !== 429) throw err
          const retry = err.headers?.get?.('retry-after') ?? err.headers?.['retry-after']
          const delay = Number.isFinite(Number(retry)) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()
          const wait = Number.isFinite(delay) && delay > 0 ? delay : 60000
          retryAt = Math.max(retryAt, Date.now() + wait)
          console.warn('Generation failed Gemini 429', GEMINI_MODEL || 'gemini-helium', 'cooldown ms', wait)
          check(false, 429, limited)
        }
      }
    },
  }
}
