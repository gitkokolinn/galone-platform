import {serveTiltedVideo} from '../../services/tiltedVideo.js';
import {getLiveBoard} from '../../services/liveBoard.js';
import { getCurrentDrawing, getDrawingHistory, getCurrentDrawingBets, getBetHistory, getBetBettedHistory, getRefundVideos, getResultsWithStatus } from "../../controllers/api/drawing.js"
export default async function drawingRoutes(fastify, opts) {
  fastify.get('/live-board',getLiveBoard);
  
  fastify.get('/drawing/replay-media/:file',serveTiltedVideo);
  fastify.get('/drawing/current', { preHandler: [] }, getCurrentDrawing);
  fastify.get('/drawing/history', { preHandler: [] }, getDrawingHistory);
  fastify.get('/drawing/current-bets', { preHandler: [fastify.authenticate] }, getCurrentDrawingBets);
  fastify.get('/drawing/bet-history', { preHandler: [fastify.authenticate] }, getBetHistory);
  fastify.get('/drawing/bet-betted-history', { preHandler: [fastify.authenticate] }, getBetBettedHistory);
  fastify.get('/drawing/refund-videos', { preHandler: [] }, getRefundVideos);
  fastify.get('/drawing/results-with-status/:user_id', { preHandler: [fastify.authenticate] }, getResultsWithStatus);
}
