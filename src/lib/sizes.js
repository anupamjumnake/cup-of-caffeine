// Items named like "Adrak (M)" and "Adrak (L)" are shown once, with both sizes inside
const sizeNames = { M: 'Medium', L: 'Large' }

function parse(item) {
  const match = item.name.match(/^(.*?)\s*\((M|L)\)/)
  return match ? { base: match[1], size: sizeNames[match[2]] } : null
}

export function fullName(item) {
  const p = parse(item)
  if (p) return `${p.base} (${p.size}), ${item.category}`
  const name = item.name.replace(` · ${item.category}`, '')
  return `${name}, ${item.category}`
}

export function groupSizes(list) {
  const groups = new Map()
  for (const item of list) {
    const p = parse(item)
    const key = p ? `${item.category}|${p.base}` : item.id
    if (!groups.has(key)) groups.set(key, { key, item, name: p?.base, sizes: p ? [] : null })
    if (p) groups.get(key).sizes.push({ ...item, size: p.size })
  }
  return [...groups.values()]
}
