import { expect, it } from 'vitest'
import { Ticket } from '../domain/ticket'
import { classifyFake } from '../integrations/ai-client'
import { TicketUpdate } from '../repositories/ticket-repository'
import { TriageService } from './triage-service'

function pending(id: string, title: string): Ticket {
  const now = new Date(2024, 0, 1)
  return {
    id,
    title,
    description: 'Descrição do chamado',
    status: 'open',
    category: null,
    priority: null,
    triageStatus: 'pending',
    customerId: 'c1',
    assigneeId: null,
    createdAt: now,
    updatedAt: now,
  }
}

it('classifica os pendentes e segue depois de uma falha', async () => {
  const updates: Record<string, TicketUpdate> = {}
  const tickets = [pending('t1', 'Erro [falha-ia]'), pending('t2', 'Fatura urgente')]
  const service = new TriageService(
    {
      listPendingTriage: async () => tickets,
      update: async (id, data) => {
        updates[id] = data
        return tickets[0]
      },
    },
    async (ticket) => classifyFake(ticket),
  )
  await service.runOnce()
  expect(updates).toEqual({
    t1: { triageStatus: 'failed' },
    t2: { category: 'billing', priority: 'urgent', triageStatus: 'done' },
  })
})
