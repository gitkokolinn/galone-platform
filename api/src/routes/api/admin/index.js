import authRoutes from './auth.js';
import dashboardRoutes from './dashboard.js';
import usersRoutes from './users.js';
import rechargeRoutes from './recharge.js';
import withdrawRoutes from './withdraw.js';
import cashbackRoutes from './cashback.js';
import fraudRoutes from './fraud.js';
import reportsRoutes from './reports.js';
import adminsRoutes from './admins.js';
import settingsRoutes from './settings.js';
import drawingsRoutes from './drawings.js';

export default async function adminRoutes(fastify, opts) {
  await fastify.register(authRoutes);
  await fastify.register(dashboardRoutes);
  await fastify.register(usersRoutes);
  await fastify.register(rechargeRoutes);
  await fastify.register(withdrawRoutes);
  await fastify.register(cashbackRoutes);
  await fastify.register(fraudRoutes);
  await fastify.register(reportsRoutes);
  await fastify.register(adminsRoutes);
  await fastify.register(settingsRoutes);
  await fastify.register(drawingsRoutes);
}
