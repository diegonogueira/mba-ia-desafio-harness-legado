import { Router } from 'express'
import { AuthService } from '../../services/auth-service'
import { asyncHandler } from '../errors'
import { currentUser, requireAuth, signToken } from '../middlewares/auth'

export function authRoutes(auth: AuthService) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await auth.register(req.body))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await auth.login(req.body)
      res.json({ token: signToken(user), user })
    }),
  )

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json(await auth.getUser(currentUser(req).id))
    }),
  )

  return router
}
