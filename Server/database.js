import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'

const { Schema, model } = mongoose
const userSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true, select: false },
  imagekitEndpoint: String,
  credits: { type: Number, default: 20, min: 0 },
  redeemed: { type: [String], default: [], select: false },
}, { timestamps: true })

// Keep new registrations independent of unrelated unique indexes on "users".
// Existing accounts retain their original identifiers, credits, and ownership.
export const User = model('QuickGPTUser', userSchema, 'quickgptusers')
const previousSchema = userSchema.clone()
previousSchema.set('autoCreate', false)
previousSchema.set('autoIndex', false)
export const LegacyUser = model('LegacyQuickGPTUser', previousSchema, 'users')

export async function accountById(id) {
  return await User.findById(id) ?? await LegacyUser.findById(id)
}

export async function accountModel(id) {
  return await User.exists({ _id: id }) ? User : LegacyUser
}

const messageSchema = new Schema({
  role: { type: String, enum: ['user', 'assistant'] },
  content: String,
  timestamp: { type: Date, default: Date.now },
  isImage: Boolean,
  isPublished: Boolean,
  provider: String,
})
const chatSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  name: { type: String, default: 'New Chat' },
  messages: [messageSchema],
}, { timestamps: true })
chatSchema.index({ userId: 1, updatedAt: -1 })
export const Chat = model('Chat', chatSchema)

export const Picture = model('Picture', new Schema({
  userId: Schema.Types.ObjectId,
  userName: String,
  chatId: { type: Schema.Types.ObjectId, index: true },
  published: { type: Boolean, index: true },
  data: { type: Buffer, select: false },
  provider: String,
  fileId: String,
}, { timestamps: true }))

const Setting = model('Setting', new Schema({ _id: String, value: String }))
export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
  await Promise.all([User.init(), Chat.init(), Picture.init()])
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  const setting = await Setting.findOneAndUpdate({ _id: 'session-key' },
    { $setOnInsert: { value: randomBytes(48).toString('hex') } },
    { upsert: true, returnDocument: 'after' })
  return setting.value
}
