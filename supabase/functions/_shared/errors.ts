// Turns any error into something safe to show a site visitor: a plain-language
// message, an HTTP status, and a short code. Raw provider errors (JSON bodies,
// model IDs, stack traces) are never passed through; log them server-side instead.
import Anthropic from "@anthropic-ai/sdk"

export interface ErrorDescription {
  message: string
  status: number
  code: string
}

// An error whose message was written for the visitor and can be shown as is.
export class UserFacingError extends Error {
  constructor(message: string, public status = 400, public code = "bad_request") {
    super(message)
    this.name = "UserFacingError"
  }
}

const OWNER_HINT = "Please let the site owner know through the Contact section."

export function describeError(error: unknown): ErrorDescription {
  if (error instanceof UserFacingError) {
    return { message: error.message, status: error.status, code: error.code }
  }

  if (error instanceof Anthropic.APIError) {
    // 404 on a Messages request means the configured model no longer exists (retired).
    if (error instanceof Anthropic.NotFoundError) {
      console.error("The configured Claude model was not found (likely retired). Fix: npx supabase secrets set CLAUDE_MODEL=<current-model-id>")
      return {
        message: `This feature is offline because the AI model it runs on has been retired by its provider, and the site needs an update. ${OWNER_HINT}`,
        status: 503,
        code: "model_unavailable",
      }
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return {
        message: `This feature is offline because of a setup problem on the site's side. ${OWNER_HINT}`,
        status: 503,
        code: "service_misconfigured",
      }
    }
    // Rate limits, overload (529), provider outages, and dropped connections (no status).
    const status = (error as { status?: number }).status
    if (status === undefined || status === 429 || status >= 500) {
      return {
        message: "The AI service is busy right now. Please try again in a minute.",
        status: 503,
        code: "service_busy",
      }
    }
  }

  return {
    message: "Something went wrong on the site's side. Please try again in a few minutes.",
    status: 500,
    code: "internal_error",
  }
}
