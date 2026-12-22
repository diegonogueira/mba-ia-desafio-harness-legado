import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { UploadedFile } from '../domain/attachment'
import { AppError } from '../domain/errors'
import { CurrentUser } from '../domain/user'
import { AttachmentRepository } from '../repositories/attachment-repository'
import { TicketService } from './ticket-service'

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain']

export class AttachmentService {
  constructor(
    private attachments: AttachmentRepository,
    private tickets: Pick<TicketService, 'getById'>,
    private directory: string,
  ) {}

  async upload(user: CurrentUser, ticketId: string, file: UploadedFile | undefined) {
    await this.tickets.getById(user, ticketId)

    if (!file) {
      throw new AppError('validation_error', 'Envie o arquivo no campo file')
    }
    if (file.size > MAX_SIZE) {
      throw new AppError('file_too_large', 'O arquivo pode ter no máximo 5 MB')
    }
    if (!ALLOWED_TYPES.includes(file.mimeType)) {
      throw new AppError('unsupported_type', 'Tipo de arquivo não suportado')
    }

    fs.mkdirSync(this.directory, { recursive: true })
    const storedName = crypto.randomUUID() + path.extname(file.originalName)
    fs.writeFileSync(path.join(this.directory, storedName), file.content)

    return this.attachments.create({
      ticketId,
      uploaderId: user.id,
      originalName: file.originalName,
      storedName,
      mimeType: file.mimeType,
      sizeBytes: file.size,
    })
  }

  async getForDownload(user: CurrentUser, attachmentId: string) {
    const attachment = await this.attachments.findById(attachmentId)
    if (!attachment) {
      throw new AppError('not_found', 'Anexo não encontrado')
    }
    try {
      await this.tickets.getById(user, attachment.ticketId)
    } catch {
      throw new AppError('not_found', 'Anexo não encontrado')
    }
    return { attachment, directory: this.directory }
  }
}
