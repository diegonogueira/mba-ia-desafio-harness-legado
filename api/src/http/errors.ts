import { NextFunction, Request, RequestHandler, Response } from 'express'
import { AppError, ErrorCode } from '../domain/errors'

const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  invalid_credentials: 401,
  forbidden: 403,
  not_found: 404,
  email_taken: 409,
  invalid_transition: 409,
  file_too_large: 413,
  unsupported_type: 415,
  validation_error: 422,
}

export function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

// O Express reconhece o tratador de erro pelos quatro parâmetros.
export function errorHandler(err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(STATUS[err.code]).json({ error: err.code, message: err.message })
  }
  if (err.name === 'MulterError') {
    return res.status(422).json({ error: 'validation_error', message: err.message })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
