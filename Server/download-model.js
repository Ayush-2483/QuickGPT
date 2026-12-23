import { createHash } from 'node:crypto'
import path from 'node:path'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { modelFile, modelPath } from './paths.js'

const expected = '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'
async function valid(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex') === expected
}
if (!existsSync(modelPath)) {
  const temp = modelPath + '.' + process.pid + '.part'
  await mkdir(path.dirname(modelPath), { recursive: true })
  console.log('Downloading Qwen2.5 0.5B Instruct (491 MB) from the official Qwen repository…')
  try {
    const response = await fetch('https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/' + modelFile)
    if (!response.ok) throw Error('Model download failed, HTTP ' + response.status)
    await pipeline(response.body, createWriteStream(temp, { flags: 'wx' }))
    if (!(await valid(temp))) throw Error('Model verification failed. Run npm run model to retry.')
    await rename(temp, modelPath)
  } finally {
    await rm(temp, { force: true })
  }
} else if (!(await valid(modelPath))) {
  throw Error('Unexpected model file. Move it aside before trying again at ' + modelPath)
}
console.log('Local model verified at ' + modelPath)
