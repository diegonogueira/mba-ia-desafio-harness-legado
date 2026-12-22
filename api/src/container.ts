// Liga repositórios, integrações e services. Só as entradas (main.ts e o worker) importam daqui.
import { env } from './config/env'
import { classifyTicket, suggestReply } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { TicketService } from './services/ticket-service'
import { TriageService } from './services/triage-service'

const tickets = new TicketService(ticketRepository, replyRepository, userRepository, suggestReply)

export const services = {
  attachments: new AttachmentService(attachmentRepository, tickets, env.UPLOAD_DIR),
  auth: new AuthService(userRepository),
  health: new HealthService(healthRepository),
  stats: new StatsService(ticketRepository),
  tickets,
  triage: new TriageService(ticketRepository, classifyTicket),
}
