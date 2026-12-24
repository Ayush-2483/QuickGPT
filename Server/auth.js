import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { User, LegacyUser, accountById, Chat } from './database.js'
import { check } from './errors.js'

export const account = user => ({
  _id: user.id,
  name: user.name?.trim() || 'User',
  email: user.email,
  credits: user.credits
})
const cookie = 'quickgpt_session'
export function authentication(secret, secure = false) {
  const options = { httpOnly: true, secure, sameSite: 'lax', path: '/api' }
  const router = Router()
  const limit = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in a minute.' },
  })
  function signIn(user, res) {
    const token = jwt.sign({ sub: user.id }, secret, { expiresIn: '7d' })
    res.cookie(cookie, token, { ...options, maxAge: 7 * 86400000 })
    res.json({ user: account(user) })
  }
  router.post('/auth/logout', (req, res) => {
    res.clearCookie(cookie, options).json({ ok: true })
  })
  router.post(['/auth/register', '/auth/login'], limit, async (req, res) => {
    const { name, email, password } = req.body || {}
    check(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), 400, 'Enter a valid email address.')
    check(typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72,
      400, 'Use a password of at least 8 characters and at most 72 bytes.')
    const address = email.trim().toLowerCase()
    if (req.path === '/auth/register') {
      check(typeof name === 'string' && name.trim() && name.trim().length <= 50, 400, 'Enter a name of up to 50 characters.')
      check(!await LegacyUser.exists({ email: address }), 409, 'This email is already registered. Try signing in.')
      const user = await User.create({ name: name.trim(), email: address, password: await bcrypt.hash(password, 12) })
      try {
        await Chat.create({ userId: user._id })
      } catch (err) {
        // Registration never issued a cookie. Do not leave a half-created account.
        await User.deleteOne({ _id: user._id })
        throw err
      }
      return signIn(user, res)
    }
    const user = await User.findOne({ email: address }).select('+password')
      ?? await LegacyUser.findOne({ email: address }).select('+password')
    check(typeof user?.password === 'string' && await bcrypt.compare(password, user.password),
      401, 'Email or password is incorrect.')
    signIn(user, res)
  })
  router.use(async (req, res, next) => {
    let id
    try {
      id = jwt.verify(req.cookies[cookie], secret, { algorithms: ['HS256'] }).sub
    } catch {
      // A browser visiting for the first time has no session cookie.
    }
    req.user = id && await accountById(id)
    if (req.user?.$isDefault('credits')) {
      // Only repair older users that have no balance field. Zero is a valid balance.
      const result = await req.user.constructor.updateOne(
        { _id: id, credits: { $exists: false } },
        { $set: { credits: req.user.credits } }
      )
      if (!result.matchedCount) req.user = await accountById(id)
    }
    if (req.path === '/session' && !req.user) return res.json({ user: null })
    check(req.user, 401, 'Sign in to continue.')
    next()
  })
  return router
}
