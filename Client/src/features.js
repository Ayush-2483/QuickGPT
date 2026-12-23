export const ideas = [
  ['Write', 'Draft a friendly follow-up email', 'Write a short, friendly follow-up email after a job interview. Include a subject line and a personal thank-you.'],
  ['Code', 'Explain SQL joins with examples', 'Explain INNER JOIN and LEFT JOIN using two small tables and example SQL queries.'],
  ['Imagine', 'A cricket match at sunset', 'A young cricket player hitting a cover drive on a sunlit field at golden hour, cinematic sports photography, warm light, detailed action shot.', 'image'],
  ['Explore', 'Plan a 3-day trip to Jaipur', 'Plan a relaxed three-day visit to Jaipur with landmarks, local food and a daily schedule.'],
  ['Learn', 'Turn a topic into a mini quiz', 'Give me a five-question quiz on the solar system, with the answers after the last question.'],
  ['Sketch', 'Moonlight over a quiet ocean', 'A little sailboat on a moonlit ocean under a sky of stars', 'sketch'],
  ['Write', 'Start a mystery in 100 words', 'Write a 100-word mystery that starts on a night train and ends with an unexpected discovery.'],
  ['Code', 'Build a simple React counter', 'Write a small React counter using useState, with increment, decrement and reset buttons. Explain how the state changes.'],
  ['Imagine', 'A neon city after the rain', 'A futuristic city reflected in rain puddles at dusk, violet neon signs, cinematic street photography, realistic lighting.', 'image'],
  ['Explore', 'Brainstorm a weekend project', 'Suggest five useful weekend projects I could build with React and MongoDB. For each, list the first three steps.'],
  ['Learn', 'Understand how an API works', 'Explain how an API works to a beginner with a practical example and a sample JSON response.'],
  ['Sketch', 'Pine forest at sunrise', 'Emerald green pine forest in the mountains at sunrise', 'sketch'],
  ['Write', 'Polish a paragraph', 'Rewrite the following paragraph so it sounds clear, friendly and confident. Keep the meaning the same.\n\n'],
  ['Code', 'Find the bug in my code', 'Review this code, explain the bug in simple language and give me a corrected version.\n\n'],
  ['Explore', 'Create a study schedule', 'Plan a seven-day study routine to learn JavaScript basics in one hour a day.'],
  ['Learn', 'Practice interview questions', 'Act as an interviewer for a junior web developer position. Ask me one question at a time and give feedback on each answer.'],
  ['Imagine', 'A tiny cabin among the stars', 'A cozy wooden cabin on a floating island among stars and violet nebulae, warm glowing windows, dreamlike digital art.', 'image'],
  ['Sketch', 'Desert dunes in warm colors', 'Rolling orange desert dunes at sunset', 'sketch'],
].map(([category,title,prompt,mode='text']) => ({ category,title,prompt,mode }))

export function downloadChat(chat) {
  const transcript = chat.messages.map(message => {
    const content = message.isImage ? '![Generated image](' + new URL(message.content, location.origin).href + ')' : message.content
    return '## ' + (message.role === 'user' ? 'You' : 'QuickGPT') + '\n\n' + content
  }).join('\n\n')
  const blob = new Blob(['# ' + chat.name + '\n\n' + transcript], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'QuickGPT - ' + chat.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0,65) + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0,2).map(item => Array.from(item)[0]).join('').toUpperCase()
}
