
import { ApiError } from '../utils/ApiError.js'

export function receiveDebugWebhook(req, res, next) {
  try {
    const { event, eventId, data } = req.body || {}

    if (
      typeof event !== 'string' ||
      !event.trim() ||
      event.length > 100
    ) {
      throw new ApiError(
        400,
        'INVALID_WEBHOOK_EVENT',
        'A valid webhook event is required.',
      )
    }

    if (
      typeof eventId !== 'string' ||
      !eventId.trim() ||
      eventId.length > 150
    ) {
      throw new ApiError(
        400,
        'INVALID_WEBHOOK_EVENT_ID',
        'A valid webhook event ID is required.',
      )
    }

    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data)
    ) {
      throw new ApiError(
        400,
        'INVALID_WEBHOOK_DATA',
        'Webhook data must be a JSON object.',
      )
    }

    return res.status(202).json({
      success: true,
      message: 'Webhook received successfully.',
      data: {
        received: true,
        event,
        eventId,
        receivedAt: new Date().toISOString(),
      },
    })
  } catch (error) {
    return next(error)
  }
}
