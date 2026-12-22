export interface Attachment {
  id: string
  ticketId: string
  uploaderId: string
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}

export interface UploadedFile {
  originalName: string
  mimeType: string
  size: number
  content: Buffer
}
