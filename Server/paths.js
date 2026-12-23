import path from 'node:path'
import os from 'node:os'

export const modelFile = 'qwen2.5-0.5b-instruct-q4_k_m.gguf'
export const modelPath = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.cache'), 'QuickGPT', modelFile)
