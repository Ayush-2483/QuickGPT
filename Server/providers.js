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
  const { IMAGEKIT_URL_ENDPOINT, IMAGEKIT_PRIVATE_KEY } = process.env
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim()
  const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim()
  const gemini = GEMINI_API_KEY && new OpenAI({
    apiKey: GEMINI_API_KEY, baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    maxRetries: 0,
    timeout: 30000,
  })
  const openai = process.env.OPENAI_API_KEY?.trim() && new OpenAI({
    apiKey: process.env.OPENAI_API_KEY.trim(), baseURL: 'https://api.openai.com/v1',
    maxRetries: 0, timeout: 30000,
  })
  const openaiModel = process.env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini'
  const cooldown = { Gemini: 0, OpenAI: 0 }

  function pause(name, err) {
    const value = err.headers?.get?.('retry-after') ?? err.headers?.['retry-after']
    const ms = Number.isFinite(Number(value)) ? Number(value) * 1000 : Date.parse(value) - Date.now()
    const delay = ms > 0 ? ms : 60000
    cooldown[name] = Math.max(cooldown[name], Date.now() + delay)
    console.warn(name, '429 cooldown ms', delay)
  }

  return {
    textName: gemini ? 'Gemini' : openai ? 'OpenAI' : 'Qwen 0.5B',
    textBackup: gemini && openai ? 'OpenAI' : undefined,
    ...imagekitProvider({ endpoint: IMAGEKIT_URL_ENDPOINT, privateKey: IMAGEKIT_PRIVATE_KEY }),
    async text(prompt, messages, signal, report = () => {}) {
      const history = messages.filter((msg, i) => !msg.isImage && !messages[i+1]?.isImage)
      if (!gemini && !openai) {
        check(!process.env.RENDER_EXTERNAL_URL || existsSync(modelPath), 503,
          'Text chat is not configured on this server. You can still use Sketch.')
        return localText(prompt, history, signal)
      }
      const { setTimeout: sleep } = await import('node:timers/promises')
      const limited = 'Text usage limit reached. Try later. No credits used.'
      const ask = async (client, model, recent) => {
        signal?.throwIfAborted()
        const result = await client.chat.completions.create({
          model,
          ...(client === openai ? { store: false } : {}),
          messages: [
            { role: 'system', content: instructions },
            ...recent.map(({ role, content }) => ({ role, content })),
            { role: 'user', content: prompt },
          ],
        }, { signal })
        const choice = result.choices?.[0]
        check(choice?.finish_reason !== 'content_filter' && choice?.message?.content?.trim(),
          502, 'No text was returned. Try rephrasing. No credits used.')
        return choice.message.content
      }

      for (let attempt = 0; gemini && Date.now() >= cooldown.Gemini; attempt++) {
        try {
          return await ask(gemini, GEMINI_MODEL || 'gemini-helium', history.slice(-16))
        } catch (err) {
          if (signal?.aborted || err.httpStatus) throw err
          if (err.status === 429) {
            pause('Gemini', err)
            break
          }
          const transient = [408, 500, 502, 503, 504].includes(err.status) ||
            ['APIConnectionError', 'APIConnectionTimeoutError'].includes(err.name)
          const configIssue = [401, 404].includes(err.status) || err.code === 'API_KEY_INVALID'
          if (configIssue && openai && Date.now() >= cooldown.OpenAI) break
          check(!configIssue, 503, 'Gemini key or model unavailable. Check the server configuration. No credits used.')
          if (!transient) throw err
          if (openai && Date.now() >= cooldown.OpenAI) {
            console.warn('Gemini unavailable, switching to OpenAI', err.status || err.name)
            break
          }
          if (attempt >= 2) throw err
          await sleep(1000 * 2 ** attempt + Math.random() * 500, undefined, { signal })
        }
      }

      check(openai && Date.now() >= cooldown.OpenAI, 429, limited)
      // Send only recent complete text pairs, bounded for the backup model.
      const recent = []
      let budget = Math.max(0, 12000 - prompt.length)
      for (let i = history.length - 2; i >= 0 && recent.length < 8; i -= 2) {
        const pair = history.slice(i, i + 2)
        if (pair[0].role !== 'user' || pair[1].role !== 'assistant') break
        budget -= pair[0].content.length + pair[1].content.length
        if (budget < 0) break
        recent.unshift(...pair)
      }
      report('OpenAI')
      try {
        const answer = await ask(openai, openaiModel, recent)
        console.info('QuickGPT text completed via OpenAI')
        return answer
      } catch (err) {
        if (signal?.aborted || err.httpStatus) throw err
        if (err.status === 429) {
          pause('OpenAI', err)
          check(false, 429, limited)
        }
        check(![401, 404].includes(err.status), 503, 'OpenAI key or model unavailable. Check the server configuration. No credits used.')
        console.warn('OpenAI request failed', err.status || err.name)
        check(false, 502, 'Text providers unavailable. Try later. No credits used.')
      }
    },
  }
}
