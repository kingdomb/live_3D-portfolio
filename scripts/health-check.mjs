// AI health check: sends one question to the live chat function and exits non-zero
// if it does not answer. Run weekly by .github/workflows/ai_health_check.yml so a
// retired model, a bad API key, or a broken deploy is noticed before a visitor hits it.
//
// Usage: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/health-check.mjs
const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('FAIL: SUPABASE_URL and SUPABASE_ANON_KEY must be set.');
  process.exit(1);
}

const fail = (reason) => {
  console.error(`FAIL: ${reason}`);
  process.exit(1);
};

let res;
try {
  res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: 'Health check: what is his current title?', history: [] }),
    signal: AbortSignal.timeout(120000),
  });
} catch (err) {
  fail(`chat function could not be reached (${err.message}).`);
}

const text = await res.text();
let body = null;
try {
  body = JSON.parse(text);
} catch {
  // handled below
}

if (!res.ok) {
  const detail = body?.error ? `${body.code ? `[${body.code}] ` : ''}${body.error}` : text.slice(0, 300);
  fail(`chat function answered HTTP ${res.status}: ${detail}`);
}
if (typeof body?.reply !== 'string' || body.reply.trim().length < 20) {
  fail(`chat function answered HTTP ${res.status} without a usable reply: ${text.slice(0, 300)}`);
}
if (/daily chat limit/i.test(body.reply)) {
  fail('chat function is answering with its daily-limit message, so the model was not exercised.');
}

console.log(`PASS: chat function answered (${body.reply.length} characters).`);
