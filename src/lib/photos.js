import { supabase } from './supabase.js'

const bucket = 'menu-photos'

export const photoUrl = (path) => supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl

// Shrinks a phone photo so the menu loads quickly
async function shrink(file) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
}

export async function uploadPhoto(file) {
  const path = `${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, await shrink(file), { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  return path
}

export async function removePhoto(path) {
  if (path) await supabase.storage.from(bucket).remove([path])
}
