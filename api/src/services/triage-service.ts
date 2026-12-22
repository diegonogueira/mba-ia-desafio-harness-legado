import { Ticket } from '../domain/ticket'
import { classifyTicket } from '../integrations/ai-client'
import { TicketRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

export class TriageService {
  constructor(
    private tickets: Pick<TicketRepository, 'listPendingTriage' | 'update'>,
    private classify: typeof classifyTicket,
  ) {}

  async runOnce() {
    for (const ticket of await this.tickets.listPendingTriage(BATCH_SIZE)) await this.triage(ticket)
  }

  private async triage(ticket: Ticket) {
    try {
      const { category, priority } = await this.classify(ticket)
      await this.tickets.update(ticket.id, { category, priority, triageStatus: 'done' })
      console.log(`chamado ${ticket.id} triado: ${category}/${priority}`)
    } catch (err) {
      console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : err}`)
      await this.tickets.update(ticket.id, { triageStatus: 'failed' })
    }
  }
}
