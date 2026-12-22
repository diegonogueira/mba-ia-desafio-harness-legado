import { prisma } from './prisma'

export interface HealthRepository {
  ping(): Promise<void>
}

export const healthRepository: HealthRepository = {
  async ping() {
    await prisma.$queryRaw`SELECT 1`
  },
}
