// Turns an error from supabase.functions.invoke() into a message that is safe to
// show a visitor. The edge functions answer failures with { error, code }, where
// `error` is already written in plain language; anything else gets a fallback.
export async function getFunctionErrorMessage(err, fallback) {
  // The request never reached the function (offline, blocked, DNS).
  if (err?.name === 'FunctionsFetchError') {
    return "Couldn't reach the server. Please check your connection and try again.";
  }
  // The function answered with an error status; its body is on err.context (a Response).
  if (typeof err?.context?.json === 'function') {
    try {
      const body = await err.context.json();
      if (body?.code) console.error(`Function error code: ${body.code}`);
      if (typeof body?.error === 'string' && body.error.trim()) return body.error;
    } catch {
      // Body was not JSON; use the fallback.
    }
  }
  return fallback;
}
