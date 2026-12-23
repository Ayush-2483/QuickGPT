import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import ImageKit, { toFile } from '@imagekit/nodejs'
import sharp from 'sharp'
import { check } from './errors.js'

export function publicEndpoint(value) {
  const endpoint = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : ''
  check(/^https:\/\/ik\.imagekit\.io\/[a-zA-Z0-9_-]{1,100}$/.test(endpoint) &&
    !/\/(?:demo|ikmedia|your[_-]?(?:id|imagekit[_-]?id))$/i.test(endpoint),
  400, 'Paste your own ImageKit URL endpoint, such as https://ik.imagekit.io/isdrqg69i.')
  return endpoint
}

function deliveryUrl(endpoint, prompt, id, kit) {
  const subject = encodeURIComponent(prompt.toWellFormed()).replace(/[!'()*]/g, c =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase())
  const src = '/ik-genimg-prompt-' + subject + '/quickgpt/' + id + '.png'
  if (!kit) return endpoint + src + '?tr=w-800,h-800'
  return kit.helper.buildSrc({
    urlEndpoint: endpoint, src, transformationPosition: 'query',
    transformation: [{ width: 800, height: 800 }], signed: true, expiresIn: 300,
  })
}

async function getPicture(url, signal, download, pause) {
  // An intermediate ImageKit response may be HTML with HTTP 200.
  // Poll the same URL so every retry refers to the same generation.
  for (let attempt = 0; attempt < 32; attempt++) {
    signal.throwIfAborted()
    let result
    try {
      result = await download(url, { signal, redirect: 'error' })
    } catch {
      signal.throwIfAborted()
      check(false, 502, 'Cannot reach ImageKit. Check your connection and try again.')
    }
    if (result.status === 202 || result.headers.get('is-intermediate-response') === 'true') {
      await result.body?.cancel()
      await pause(3500, undefined, { signal })
      continue
    }
    if (!result.ok) {
      await result.body?.cancel()
      check(![401, 403].includes(result.status), 502, 'ImageKit denied access. Check the endpoint, AI permissions and URL signing settings.')
      check(![402, 429].includes(result.status), 502, 'Check your ImageKit extension quota and rate limits, then retry.')
      check(false, 502, 'ImageKit returned HTTP ' + result.status + '. Check your URL endpoint and prompt.')
    }
    check(/^image\/(?:png|jpeg|webp|avif)/i.test(result.headers.get('content-type') || ''),
      502, 'ImageKit did not return an image. Check the endpoint and try again.')
    const bytes = Buffer.from(await result.arrayBuffer())
    return sharp(bytes, { limitInputPixels: 16777216 }).webp({ quality: 92 }).toBuffer()
  }
  check(false, 504, 'ImageKit is taking too long. Try again in a few minutes.')
}

export function imagekitProvider(options = {}) {
  const endpoint = options.endpoint?.trim().replace(/\/+$/, '')
  // A private key is used only with the server's own configured endpoint.
  const kit = endpoint && options.privateKey ? new ImageKit({ privateKey: options.privateKey }) : null
  return {
    imageName: 'ImageKit',
    imageSettings(user) {
      return { enabled: Boolean(endpoint || user.imagekitEndpoint), managed: Boolean(endpoint),
        endpoint: endpoint ? '' : user.imagekitEndpoint || '' }
    },
    async image(prompt, signal, user) {
      check(endpoint || user.imagekitEndpoint, 409, 'Connect your ImageKit URL endpoint in Image mode first.')
      const target = endpoint || publicEndpoint(user.imagekitEndpoint)
      const name = randomUUID()
      const url = deliveryUrl(target, prompt, name, kit)
      const data = await getPicture(url, signal, options.download || fetch, options.pause || wait)
      if (!kit) return { data }
      const fileName = name + '.webp'
      try {
        const image = await kit.files.upload({
          file: await toFile(data, fileName), fileName, folder: '/quickgpt', isPrivateFile: true,
        }, { signal })
        return { data, fileId: image.fileId }
      } catch {
        signal.throwIfAborted()
        // Generation completed. Keep the image in MongoDB if the optional DAM copy failed.
        return { data, warning: 'Image saved locally. ImageKit media library upload failed.' }
      }
    },
  }
}
