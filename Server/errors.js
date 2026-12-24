export function check(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { httpStatus: status })
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (res.destroyed) return
  if (error.code === 11000) return res.status(409).json({
    error: error.keyPattern?.email ? 'This email is already registered. Try signing in.' : 'This record already exists. Refresh and try again.',
  })
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Please check the request format and length.' })
  }
  if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message })
  console.error(req.method, req.path, error.name, error.code || error.status || '')
  res.status(500).json({ error: 'QuickGPT could not complete this request. Please try again.' })
}
