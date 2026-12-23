// Only switch on a direct request to make an image. Questions about images stay in chat.
const request = /^(?:(?:can|could|would|will)\s+you\s+)?(?:please[,\s]+)?(?:(?:create|generate|make|design|paint|draw|render|show)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:(?:photo)?realistic\s+|digital\s+|ai\s+|beautiful\s+|high[- ]quality\s+|3d\s+)*(?:images?|pictures?|photos?|photographs?|illustrations?|posters?|artwork|portraits?|logos?|wallpapers?)\b|(?:draw|paint|sketch)\s+(?:me\s+)?(?:an?\s+)?|\/image\b)\s*(?:of\s+|:\s*)?/i

export function isImageRequest(text) {
  return request.test(text.trim())
}

export function subjectForImage(text) {
  return text.trim().replace(request, '').trim() || text.trim()
}
