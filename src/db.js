import Dexie from 'dexie'

export const db = new Dexie('LifeStoryDB', {
  addons: []
})

db.version(1).stores({
  memories: '++id, title, body, occurred_at, created_at, updated_at, mood, tags, summary',
  people: '++id, name, relationship, birth_date, notes',
  places: '++id, name, lat, lng, notes',
  themes: '++id, title, description, status',
  memory_links: '++id, from_id, to_id, type'
})

db.version(2).stores({
  memories: '++id, title, body, occurred_at, created_at, updated_at, mood, tags, summary, embedding',
  people: '++id, name, relationship, birth_date, notes',
  places: '++id, name, lat, lng, notes',
  themes: '++id, title, description, status',
  memory_links: '++id, from_id, to_id, type',
  media: '++id, memoryId, blob, filename, mime, size, addedAt'
})

db.version(3).stores({
  memories: '++id, title, body, occurred_at, created_at, updated_at, mood, tags, summary, embedding',
  people: '++id, name, relationship, birth_date, notes',
  places: '++id, name, lat, lng, notes',
  themes: '++id, title, description, status, *memory_ids',
  memory_links: '++id, from_id, to_id, type',
  media: '++id, memoryId, blob, filename, mime, size, addedAt',
  place_coords: '++id, name, lat, lng, resolved_at'
})

// Helper: create a blank memory record
export function blankMemory() {
  const now = new Date().toISOString()
  return {
    title: '',
    body: '',
    occurred_at: now,
    created_at: now,
    updated_at: now,
    mood: 'neutral',
    tags: [],
    media: [],
    people: [],
    places: [],
    summary: ''
  }
}

/**
 * Get cached lat/lng for a place name (null if never resolved).
 */
export async function getPlaceCoord(name) {
  const key = name.trim().toLowerCase()
  const row = await db.place_coords.where('name').equals(key).first()
  return row ? { lat: row.lat, lng: row.lng } : null
}

/**
 * Cache a resolved lat/lng for a place name.
 */
export async function setPlaceCoord(name, lat, lng) {
  const key = name.trim().toLowerCase()
  const existing = await db.place_coords.where('name').equals(key).first()
  if (existing) {
    await db.place_coords.update(existing.id, { lat, lng, resolved_at: new Date().toISOString() })
  } else {
    await db.place_coords.add({ name: key, lat, lng, resolved_at: new Date().toISOString() })
  }
}

/**
 * People helpers
 */
export async function getAllPeople() {
  return db.people.orderBy('name').toArray()
}

export async function getPersonByName(name) {
  const key = name.trim()
  return db.people.where('name').equalsIgnoreCase(key).first()
}

export async function getOrCreatePerson(name, { relationship, birth_date, notes } = {}) {
  const existing = await getPersonByName(name)
  if (existing) return existing
  return db.people.add({ name, relationship: relationship || '', birth_date: birth_date || '', notes: notes || '' })
}

export async function getPersonMemories(personId) {
  const person = await db.people.get(personId)
  if (!person) return []
  const name = person.name
  return db.memories
    .filter((m) => (m.people || []).includes(name))
    .sortBy('occurred_at')
}

/**
 * Places helpers
 */
export async function getAllPlaces() {
  return db.places.orderBy('name').toArray()
}

export async function getPlaceByName(name) {
  const key = name.trim()
  return db.places.where('name').equalsIgnoreCase(key).first()
}

export async function getOrCreatePlace(name, { lat, lng, notes } = {}) {
  const existing = await getPlaceByName(name)
  if (existing) return existing
  return db.places.add({ name, lat: lat || null, lng: lng || null, notes: notes || '' })
}

export async function getPlaceMemories(placeId) {
  const place = await db.places.get(placeId)
  if (!place) return []
  const name = place.name
  return db.memories
    .filter((m) => (m.places || []).includes(name))
    .sortBy('occurred_at')
}

/**
 * Memory-to-memory links
 */
export async function addMemoryLink(fromId, toId, type) {
  return db.memory_links.add({ from_id: fromId, to_id: toId, type })
}

export async function getMemoryLinks(memoryId) {
  return db.memory_links
    .filter((l) => l.from_id === memoryId || l.to_id === memoryId)
    .toArray()
}

export async function deleteMemoryLink(linkId) {
  return db.memory_links.delete(linkId)
}
