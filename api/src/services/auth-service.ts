import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { AppError } from '../domain/errors'
import { PublicUser, User } from '../domain/user'
import { UserRepository } from '../repositories/user-repository'

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres'),
})

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
})

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new AppError('validation_error', parsed.error.issues[0].message)
  return parsed.data
}

function serializeUser(user: User): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

export class AuthService {
  constructor(private users: UserRepository) {}

  async register(input: unknown) {
    const { name, email, password } = parse(registerSchema, input)
    const existing = await this.users.findByEmail(email)
    if (existing) throw new AppError('email_taken', 'E-mail já cadastrado')
    const passwordHash = await bcrypt.hash(password, 10)
    const user = await this.users.create({ name, email, passwordHash, role: 'customer' })
    return serializeUser(user)
  }

  async login(input: unknown) {
    const { email, password } = parse(loginSchema, input)
    const user = await this.users.findByEmail(email)
    if (!user) throw new AppError('invalid_credentials', 'E-mail ou senha inválidos')
    const ok = await bcrypt.compare(password, user.passwordHash)
    if (!ok) throw new AppError('invalid_credentials', 'E-mail ou senha inválidos')
    return serializeUser(user)
  }

  async getUser(id: string) {
    const user = await this.users.findById(id)
    if (!user) throw new AppError('unauthorized', 'Usuário não encontrado')
    return serializeUser(user)
  }
}
