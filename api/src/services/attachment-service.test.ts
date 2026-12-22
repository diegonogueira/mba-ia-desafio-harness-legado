import { describe, expect, it } from 'vitest'
import { AppError } from '../domain/errors'
import { Ticket } from '../domain/ticket'
import { CurrentUser } from '../domain/user'
import { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'

const ticket = { id: 't1', customerId: 'c1' } as Ticket

const fakeTickets = {
  getById: async (user: CurrentUser, id: string) => {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new AppError('not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}

const fakeAttachments: AttachmentRepository = {
  create: async (data) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const owner: CurrentUser = { id: 'c1', role: 'customer' }

function file(size: number, mimeType: string) {
  return { size, mimeType, originalName: 'arquivo', content: Buffer.from('') }
}

describe('AttachmentService', () => {
  const service = new AttachmentService(fakeAttachments, fakeTickets, 'nao-usada-nos-testes')

  it('exige arquivo', async () => {
    await expect(service.upload(owner, 't1', undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const big = file(5 * 1024 * 1024 + 1, 'text/plain')
    await expect(service.upload(owner, 't1', big)).rejects.toMatchObject({ code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(owner, 't1', file(10, 'image/gif'))).rejects.toMatchObject({ code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    const other: CurrentUser = { id: 'c2', role: 'customer' }
    await expect(service.upload(other, 't1', undefined)).rejects.toMatchObject({ code: 'not_found' })
  })
})
