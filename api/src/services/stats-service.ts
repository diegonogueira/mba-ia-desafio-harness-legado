import { TicketStats } from '../domain/stats'
import { TicketRepository } from '../repositories/ticket-repository'

export class StatsService {
  constructor(private tickets: Pick<TicketRepository, 'countByGroup'>) {}

  async summary(): Promise<TicketStats> {
    const { status, category, priority } = await this.tickets.countByGroup()
    const stats: TicketStats = {
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    }
    for (const row of status) stats.byStatus[row.value] = row.total
    for (const row of category) stats.byCategory[row.value ?? 'untriaged'] = row.total
    for (const row of priority) stats.byPriority[row.value ?? 'untriaged'] = row.total
    return stats
  }
}
