/**
 * Media storage for Life Story PWA.
 *
 * Photos and documents are stored as Blobs directly in IndexedDB (via Dexie).
 * Each file gets an auto-generated ID. We keep filename, MIME type, size,
 * the memory it belongs to, and the date it was added.
 *
 * Because IndexedDB has storage quotas that vary by browser and device,
 * expose helpers to estimate usage and delete individual files.
 * For large collections, consider offloading to a server (Phase 3).
 */

import { db } from './db.js'

/**
 * Save a File (from <input type="file">) into IndexedDB attached to a memory.
 * Returns the inserted record with a revocable object URL for display.
 */
export async function addMediaFile(memoryId, file) {
  const arrayBuffer = await file.arrayBuffer()
  const blob = new Blob([arrayBuffer], { type: file.type })

  const id = await db.media.add({
    memoryId,
    blob,
    filename: file.name,
    mime: file.type,
    size: file.size,
    addedAt: new Date().toISOString()
  })

  const record = await db.media.get(id)
  record.objectUrl = URL.createObjectURL(record.blob)
  return record
}

/**
 * Get all media records attached to a memory, each with a revocable object URL.
 */
export async function getMediaForMemory(memoryId) {
  const records = await db.media.where('memoryId').equals(memoryId).toArray()
  return records.map(r => ({
    id: r.id,
    memoryId: r.memoryId,
    filename: r.filename,
    mime: r.mime,
    size: r.size,
    addedAt: r.addedAt,
    objectUrl: URL.createObjectURL(r.blob)
  }))
}

/**
 * Delete a single media file and revoke its object URL.
 */
export async function deleteMediaFile(mediaId) {
  const record = await db.media.get(mediaId)
  if (record && record.objectUrl) {
    URL.revokeObjectURL(record.objectUrl)
  }
  await db.media.delete(mediaId)
}

/**
 * Revoke all object URLs for a list of media records (call when unmounting).
 */
export function revokeMediaUrls(records) {
  for (const r of records) {
    if (r.objectUrl) {
      URL.revokeObjectURL(r.objectUrl)
    }
  }
}

/**
 * Estimate total media size in bytes stored in IndexedDB.
 */
export async function estimateMediaSize() {
  const records = await db.media.toArray()
  return records.reduce((sum, r) => sum + (r.size || 0), 0)
}
