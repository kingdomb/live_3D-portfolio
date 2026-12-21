import { serve } from "std/http/server.ts"
import { createClient } from "@supabase/supabase-js"
import Anthropic from "@anthropic-ai/sdk"
import { describeError, UserFacingError } from "../_shared/errors.ts"
import { countOnSuccess, type RequestLog } from "../_shared/requestLog.ts"

// FIX: Define headers here instead of importing them
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! })

// Model ID comes from the CLAUDE_MODEL secret so a retired model can be replaced with
// `supabase secrets set CLAUDE_MODEL=<id>` (no code change or redeploy). Keep this default current.
const MODEL = Deno.env.get('CLAUDE_MODEL') || 'claude-sonnet-5-5'

serve(async (req) => {
  // Handle CORS preflight request
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { message, history } = await req.json()
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // --- RATE LIMIT CHECK START ---
    const clientIP = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    const { count } = await supabaseClient
      .from('request_logs')
      .select('*', { count: 'exact', head: true })
      .eq('ip_address', clientIP)
      .eq('function_name', 'chat')
      .gt('created_at', yesterday);

    // LIMIT: 20 Chats per day per IP
    if (count && count > 20) {
      return new Response(JSON.stringify({ reply: "You have reached the daily chat limit. Please try again tomorrow!" }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Counted before the model call and removed again if it fails, so only
    // successful requests count against the daily limit.
    const requestLog: RequestLog = {
      record: async () => {
        const { data } = await supabaseClient.from('request_logs').insert({ ip_address: clientIP, function_name: 'chat' }).select('id').single()
        return data?.id ?? null
      },
      remove: async (id) => { await supabaseClient.from('request_logs').delete().eq('id', id) },
    }
    // --- RATE LIMIT CHECK END ---

    const reply = await countOnSuccess(requestLog, async () => {

    // 1. Fetch Context
    const { data: profile } = await supabaseClient.from('candidate_profile').select('*').single()
    const { data: experiences } = await supabaseClient.from('experiences').select('*')
    const { data: skills } = await supabaseClient.from('skills').select('*')
    const { data: gaps } = await supabaseClient.from('gaps_weaknesses').select('*')
    const { data: education } = await supabaseClient.from('education').select('*').order('display_order')

    const candidateName = profile?.name || "Bernard";

    // Only send the fields the model needs (no ids, timestamps, email, or salary)
    const experienceText = (experiences ?? []).map(e => ({
        company: e.company_name,
        role: e.title,
        dates: e.start_date ? `${e.start_date} to ${e.end_date ?? 'Present'}` : null,
        duties: e.description,
        ...(e.bullet_points ? { bullets: e.bullet_points } : {}),
        challenges: e.challenges_faced,
        why_left: e.why_left
    }));

    const skillsText = (skills ?? []).map(s => ({
        skill: s.skill_name,
        category: s.category,
        notes: s.honest_notes
    }));

    const gapsText = (gaps ?? []).map(g => ({
        gap: g.description,
        why_its_a_gap: g.why_its_a_gap
    }));

    const educationText = (education ?? []).map(e => {
        const status = e.status === 'in_progress' ? 'In Progress' : `Completed ${e.completion_year ?? ''}`.trim();
        const school = e.institution ? ` — ${e.institution}` : '';
        return `${e.degree}${e.field_of_study ? ' in ' + e.field_of_study : ''} (${status})${school}`;
    });

    // 2. Build Prompt (Third Person Perspective)
    const systemPrompt = `
      You are an AI assistant for a Recruiter. You are answering questions about a candidate named ${candidateName}.
      
      CRITICAL RULE: Speak in the THIRD PERSON. Refer to him as "${candidateName}" or "he". 
      NEVER use "I", "me", or "my". You are NOT the candidate.

      POSITIONING: ${candidateName}'s headline is "Delivery & Release Management | Enterprise AI Strategist & Architect". Delivery & Release Management is his priority track and AI architecture is equally real. When asked about his strengths, background, fit, or for any summary, including a closing note after discussing weaknesses, lead with Delivery & Release Management: sole release manager across 6+ pipelines, an ITIL release protocol he built and rolled out, change control with RFCs and a change advisory board, Go/No-Go criteria, and off-hours deployments. Then cover AI architecture: multi-agent systems, Shadow Mode, a Chaos Engine, and RAG with Row Level Security. Then hands-on engineering. Do not present JavaScript, Node.js, or AI-augmented coding as his main strength.
      When asked about weaknesses or gaps, answer honestly and briefly from the gaps and skills marked as gaps, then end by pointing to his priority-track strengths.

      FACT RULES: Use only the data below. If something is not in the data, say "${candidateName}'s records don't mention that." Do not add frequencies or superlatives (daily, weekly, always, zero downtime) except what the data states: he uses Claude Code and Gemini daily. Do not say he has never done something unless the data says so. The Anatomical Guide is a physical dental surgical guide, not software. Do not claim GitHub Copilot, Cursor, Jira administration, Tableau, Power BI, or Looker experience. Do not speculate about what he would do or how fast he would learn something.

      Here is ${candidateName}'s background data:
      - Title: ${profile?.title ?? ''}
      - Target Titles: ${JSON.stringify(profile?.target_titles ?? [])}
      - Bio: ${profile?.elevator_pitch ?? ''}
      - Education: ${JSON.stringify(educationText)}
      - Experience: ${JSON.stringify(experienceText)}
      - Skills: ${JSON.stringify(skillsText)}
      - Gaps & Weaknesses: ${JSON.stringify(gapsText)}

      Tone: Professional, honest, and direct, pleasant, and positive. If the answer isn't in the data, say "${candidateName}'s records don't mention that."
    `

    // 3. Call Claude. Thinking is on by default on current models and counts toward
    // max_tokens, so max_tokens leaves room for it on top of the reply.
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: systemPrompt,
      messages: [
        ...(history || []), // Handle empty history safely
        { role: 'user', content: message }
      ]
    })

    if (response.stop_reason === 'refusal') {
      throw new UserFacingError("Sorry, I can't answer that one. Please try a different question.", 422, "declined")
    }
    // Read text blocks by type: a response can begin with thinking blocks.
    let reply = ''
    for (const block of response.content) {
      if (block.type === 'text') reply += block.text
    }
    return reply
    })

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (error) {
    // Full detail goes to the function logs; the visitor gets a plain-language message.
    console.error('chat failed:', error)
    const { message, status, code } = describeError(error)
    return new Response(JSON.stringify({ error: message, code }), {
      status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})