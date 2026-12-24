import express from 'express'
import cookieParser from 'cookie-parser'
import { isObjectIdOrHexString } from 'mongoose'
import { User, Chat, Picture } from './database.js'
import { check, handleError } from './errors.js'
import { account, authentication } from './auth.js'
import { billing } from './razorpay.js'
import { providers } from './providers.js'
import { publicEndpoint } from './imagekit.js'
import { illustration } from './local-art.js'
import { isImageRequest, subjectForImage } from '../Client/src/imagePrompt.js'

export function createApp(secret, ai = providers(), payments = billing()) {
  const app = express()

  if (process.env.RENDER_EXTERNAL_URL) app.set('trust proxy', 1)
  const api = express.Router()
  const active = new Set()
  const external = process.env.RENDER_EXTERNAL_URL ? new URL(process.env.RENDER_EXTERNAL_URL) : null
  app.disable('x-powered-by')
  app.get('/healthz', (_req, res) => {
    const ready = User.db.readyState === 1
    res.set('Cache-Control', 'no-store').status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'database unavailable',
      revision: process.env.RENDER_GIT_COMMIT?.slice(0, 8),
    })
  })
  app.use((req, res, next) => {
    const host = req.get('host')
    const allowed = external ? host?.toLowerCase() === external.host : /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
    check(allowed, 403, 'Unexpected request host.')
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'same-origin')
    res.set('X-Frame-Options', 'SAMEORIGIN')
    next()
  })
  app.use('/api', api)
  api.post('/stripe/webhook', express.raw({ type: 'application/json' }), payments.webhook)
  api.post('/razorpay/webhook', express.raw({ type: 'application/json' }), payments.razorWebhook)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.get('origin')
      const expected = external?.origin ?? ('http://' + req.get('host'))
      check(!origin || origin === expected, 403, 'Request origin does not match.')
      check(req.is('application/json'), 415, 'Expected a JSON request.')
    }
    next()
  })
  api.use(express.json({ limit: '48kb' }), cookieParser(), authentication(secret, external?.protocol === 'https:'))
  api.get('/session', async (req, res) => {
    const chats = await Chat.find({ userId: req.user.id }).sort({ updatedAt: -1 }).lean()
    res.json({ user: account(req.user), chats, plans: payments.plans, billing: payments.mode, text: ai.textName, textBackup: ai.textBackup, image: ai.imageName,
      imagekit: ai.imageSettings(req.user) })
  })
  api.post('/imagekit', async (req, res) => {
    check(!ai.imageSettings(req.user).managed, 409, 'The server already supplies an ImageKit endpoint.')
    const endpoint = req.body?.endpoint === '' ? '' : publicEndpoint(req.body?.endpoint)
    req.user.imagekitEndpoint = endpoint
    await req.user.constructor.updateOne({ _id: req.user.id }, { $set: { imagekitEndpoint: endpoint } })
    res.json({ imagekit: ai.imageSettings(req.user) })
  })
  api.get('/credits/balance', (req, res) => res.json({ credits: req.user.credits }))
  api.post('/credits/checkout', payments.checkout)
  api.post('/credits/verify', payments.verify)
  api.post('/chats', async (req, res) => {
    const chat = await Chat.create({ userId: req.user.id })
    res.status(201).json({ chat })
  })
  api.param('id', (req, res, next, id) => {
    check(isObjectIdOrHexString(id), 404, 'Item not found.')
    next()
  })
  api.delete('/chats/:id', async (req, res) => {
    check(!active.has(req.user.id), 409, 'Wait for the current response to finish.')
    const chat = await Chat.findOneAndDelete({ _id: req.params.id, userId: req.user.id })
    check(chat, 404, 'Chat not found.')
    await Picture.deleteMany({ chatId: chat.id, userId: req.user.id })
    res.json({ ok: true })
  })
  api.get('/community', async (req, res) => {
    const images = await Picture.find({ published: true }).select('userName provider').sort({ createdAt: -1 }).lean()
    res.json({ images: images.map(image => ({ ...image, imageUrl: '/api/images/' + image._id })) })
  })
  api.get('/images/:id', async (req, res) => {
    const image = await Picture.findOne({
      _id: req.params.id, $or: [{ published: true }, { userId: req.user.id }],
    }).select('+data')
    check(image, 404, 'Image not found.')
    res.type('image/webp').send(image.data)
  })
  api.post('/chats/:id/messages', async (req, res) => {
    const { mode, prompt, publish } = req.body || {}
    const userId = req.user.id
    check(typeof prompt === 'string' && ['image', 'sketch', 'text'].includes(mode), 400, 'Choose text, image or sketch.')
    const sketch = mode === 'sketch'
    const image = sketch || mode === 'image' || (req.body.textOnly !== true && isImageRequest(prompt))
    const limit = image ? 500 : 8000
    check(typeof prompt === 'string' && prompt.trim() && prompt.length <= limit, 400, 'Enter a prompt of up to ' + limit + ' characters.')
    const cost = image ? 2 : 1
    check(req.user.credits >= cost, 402, 'You need more credits. Choose a pack in Credits.')
    check(!active.has(userId), 409, 'A response is already in progress.')
    active.add(userId)
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(150000)])
    res.once('close', () => { if (!res.writableEnded) controller.abort() })
    let picture, charged, warning, saved = false
    try {
      const chat = await Chat.findOne({ _id: req.params.id, userId })
      check(chat, 404, 'Chat not found.')
      const input = prompt.trim()
      const question = { role: 'user', content: input, timestamp: new Date() }
      const reply = {
        role: 'assistant', isImage: image, isPublished: image && publish === true,
        provider: sketch ? 'Local illustration' : image ? ai.imageName : ai.textName,
      }
      try {
        if (image) {
          const generated = sketch ? { data: await illustration(input) }
            : await ai.image(subjectForImage(input), signal, req.user)
          warning = generated.warning
          picture = new Picture({
            ...generated, userId, userName: req.user.name, chatId: chat.id,
            provider: reply.provider, published: reply.isPublished,
          })
          reply.content = '/api/images/' + picture.id
        } else {
          reply.content = (await ai.text(input, chat.messages, signal, name => { reply.provider = name }))?.trim()
          if (!reply.content) throw Error('Empty response')
        }
        signal.throwIfAborted()
      } catch (err) {
        if (err.httpStatus) throw err
        console.warn('Generation failed', reply.provider, err.name, err.status || err.code || '')
        check(false, 502, reply.provider + ' could not finish the request. Please retry. No credits were used.')
      }
      // Bill only completed generations. Compensate if the chat cannot be saved.
      charged = await req.user.constructor.findOneAndUpdate({ _id: userId, credits: { $gte: cost } },
        { $inc: { credits: -cost } }, { returnDocument: 'after' })
      check(charged, 402, 'Insufficient credits.')
      if (picture) await picture.save()
      if (!chat.messages.length) chat.name = input.replace(/\s+/g, ' ').slice(0, 85)
      chat.messages.push(question, reply)
      await chat.save()
      saved = true
      res.json({ chat, credits: charged.credits, warning })
    } catch (err) {
      if (!saved && charged) {
        await req.user.constructor.updateOne({ _id: userId }, { $inc: { credits: cost } })
        if (picture) await Picture.deleteOne({ _id: picture.id })
      }
      throw err
    } finally {
      active.delete(userId)
    }
  })
  api.use((req, res) => res.status(404).json({ error: 'Unknown API route.' }))
  app.use(handleError)
  return app
}
