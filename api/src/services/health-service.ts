import { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private database: HealthRepository) {}

  check() {
    return this.database.ping()
  }
}
