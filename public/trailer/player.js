const video = document.querySelector('video')
const button = document.querySelector('button')
button.hidden = false
button.addEventListener('click', () => {
  video.play().catch(() => { button.hidden = true })
  video.focus({preventScroll: true})
})
video.addEventListener('play', () => { button.hidden = true })
video.addEventListener('ended', () => { button.hidden = false })
video.addEventListener('error', () => {
  const link = document.createElement('a')
  link.href = 'https://github.com/jolbol1/on-call/releases/tag/v1.0.0'
  link.textContent = 'Video unavailable. Download the trailer from GitHub ↗'
  video.parentElement.replaceChildren(link)
})
