import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// A seed roda em toda subida. As contas voltam sempre para a senha e o papel documentados; os
// chamados têm id fixo e só são criados quando faltam, para não desfazer o que já foi alterado.
async function seedUser(name: string, email: string, password: string, role: Role) {
  const data = { name, role, passwordHash: await bcrypt.hash(password, 10) }
  return prisma.user.upsert({ where: { email }, create: { email, ...data }, update: data })
}

async function main() {
  const admin = await seedUser('Admin', 'admin@balcao.dev', 'Admin@123', 'admin')
  const agent = await seedUser('Ana Atendente', 'agente@balcao.dev', 'Agente@123', 'agent')
  const customer = await seedUser('Carlos Cliente', 'cliente@balcao.dev', 'Cliente@123', 'customer')

  await prisma.ticket.upsert({
    where: { id: '5eed0000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '5eed0000-0000-4000-8000-000000000001',
      title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
      customerId: customer.id,
    },
  })

  await prisma.ticket.upsert({
    where: { id: '5eed0000-0000-4000-8000-000000000002' },
    update: {},
    create: {
      id: '5eed0000-0000-4000-8000-000000000002',
      title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress',
      category: 'technical',
      priority: 'medium',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
      },
    },
  })

  await prisma.ticket.upsert({
    where: { id: '5eed0000-0000-4000-8000-000000000003' },
    update: {},
    create: {
      id: '5eed0000-0000-4000-8000-000000000003',
      title: 'Dúvida sobre troca de senha',
      description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved',
      category: 'account',
      priority: 'low',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [
          { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
          { authorId: customer.id, body: 'Obrigado!' },
        ],
      },
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
