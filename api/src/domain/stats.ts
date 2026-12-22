import { TicketCategory, TicketPriority, TicketStatus } from './ticket'

export interface TicketStats {
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory | 'untriaged', number>
  byPriority: Record<TicketPriority | 'untriaged', number>
}
