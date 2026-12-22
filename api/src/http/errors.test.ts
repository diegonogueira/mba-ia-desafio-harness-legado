import type { Request, Response } from 'express'
import { describe, expect, it } from 'vitest'
import { AppError, ErrorCode } from '../domain/errors'
import { errorHandler } from './errors'

function respond(err: Error) {
  const sent = { status: 0, body: {} as unknown }
  const res = {
    status(code: number) {
      sent.status = code
      return res
    },
    json(body: unknown) {
      sent.body = body
      return res
    },
  }
  errorHandler(err, {} as Request, res as unknown as Response, () => undefined)
  return sent
}

describe('errorHandler', () => {
  const cases: [ErrorCode, number][] = [
    ['unauthorized', 401],
    ['invalid_credentials', 401],
    ['forbidden', 403],
    ['not_found', 404],
    ['email_taken', 409],
    ['invalid_transition', 409],
    ['file_too_large', 413],
    ['unsupported_type', 415],
    ['validation_error', 422],
  ]
  it.each(cases)('responde %s com %i', (code, status) => {
    expect(respond(new AppError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('responde 400 para JSON inválido', () => {
    const err = Object.assign(new Error('x'), { type: 'entity.parse.failed' })
    expect(respond(err)).toEqual({ status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
  })

  it('responde 422 para erro do multer', () => {
    const err = Object.assign(new Error('Unexpected field'), { name: 'MulterError' })
    expect(respond(err)).toEqual({ status: 422, body: { error: 'validation_error', message: 'Unexpected field' } })
  })
})
