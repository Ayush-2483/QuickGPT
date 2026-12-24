import { test } from 'node:test'
import assert from 'node:assert/strict'
import { providers } from '../providers.js'

// Node runs each test file in its own process. No provider network calls are allowed here.
for (const key of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'IMAGEKIT_URL_ENDPOINT', 'IMAGEKIT_PRIVATE_KEY']) {
  delete process.env[key]
}
const signal = AbortSignal.timeout(30000)
const answer = () => Response.json({ choices: [{ message: { content: 'Example' }, finish_reason: 'stop' }] })

test('a rate-limited Gemini request switches to OpenAI and skips image pairs', async t => {
  process.env.GEMINI_API_KEY = 'test'
  process.env.OPENAI_API_KEY = 'test'
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ host: new URL(url).host, data: JSON.parse(init.body) })
    if (calls.length === 1) return Response.json({ error: { message: 'quota' } }, { status: 429 })
    return answer()
  })
  const ai = providers()
  const history = [
    { role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' },
    { role: 'user', content: 'Draw a tree' }, { role: 'assistant', content: '/api/images/example', isImage: true },
  ]
  let source
  assert.equal(await ai.text('Test', history, signal, p => { source = p }), 'Example')
  assert.equal(source, 'OpenAI')
  await ai.text('Follow-up', history, signal)
  assert.deepEqual(calls.map(c => c.host), ['generativelanguage.googleapis.com', 'api.openai.com', 'api.openai.com'])
  assert.equal(calls[1].data.store, false)
  assert.deepEqual(calls[1].data.messages.slice(1).map(m => m.content), ['Hello', 'Hi', 'Test'])
})

test('explicitly filtered content never switches providers', async t => {
  process.env.GEMINI_API_KEY = 'test'
  process.env.OPENAI_API_KEY = 'test'
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: '' }, finish_reason: 'content_filter' }],
  }))
  await assert.rejects(providers().text('Test', [], signal), { httpStatus: 502 })
  assert.equal(request.mock.callCount(), 1)
})

test('OpenAI works as the only provider and invalid model errors are actionable', async t => {
  delete process.env.GEMINI_API_KEY
  process.env.OPENAI_API_KEY = 'test'
  let first = true
  t.mock.method(globalThis, 'fetch', async () => {
    if (!first) return Response.json({ error: { message: 'unknown model' } }, { status: 404 })
    first = false
    return answer()
  })
  const ai = providers()
  assert.equal(ai.textName, 'OpenAI')
  assert.equal(await ai.text('Hello', [], signal), 'Example')
  await assert.rejects(ai.text('Test', [], signal), { httpStatus: 503 })
})
