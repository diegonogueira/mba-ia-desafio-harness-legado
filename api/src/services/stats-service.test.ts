import { expect, it } from 'vitest'
import { StatsService } from './stats-service'

it('preenche com zero o que não tem chamado e conta os sem triagem', async () => {
  const service = new StatsService({
    countByGroup: async () => ({
      status: [{ value: 'open', total: 3 }],
      category: [
        { value: 'billing', total: 1 },
        { value: null, total: 2 },
      ],
      priority: [{ value: null, total: 3 }],
    }),
  })
  expect(await service.summary()).toEqual({
    byStatus: { open: 3, in_progress: 0, resolved: 0 },
    byCategory: { billing: 1, technical: 0, account: 0, other: 0, untriaged: 2 },
    byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 3 },
  })
})
