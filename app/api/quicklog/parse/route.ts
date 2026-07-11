import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { requireUser } from "@/lib/server/require-user";
import { todayInTimeZone } from "@/lib/dates";
import { loadQuickLogContext } from "@/modules/quicklog/queries";
import { sanitizeParsed } from "@/lib/quickLog";

// Voice/text quick log: turn "trained 40 minutes, had chicken with rice,
// did my evening skincare" into a STRUCTURED DRAFT for the Quick Log sheet.
// This endpoint never writes — the user reviews and saves (or doesn't).

export const runtime = "nodejs";
export const maxDuration = 60;

// Any structured-outputs-capable OpenAI model works; swap here to change it.
const MODEL = "gpt-4o";
const TRANSCRIBE_MODEL = "whisper-1";
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MAX_TEXT_CHARS = 2000;

const SetSchema = z.object({
  exercise: z.string(),
  reps: z.number().nullable(),
  weightKg: z.number().nullable(),
});
const ParseSchema = z.object({
  habitIdsDone: z.array(z.string()),
  skinAmDone: z.boolean().nullable(),
  skinPmDone: z.boolean().nullable(),
  stretchDone: z.boolean().nullable(),
  training: z
    .object({
      activity: z.string(),
      durationMinutes: z.number().nullable(),
      sets: z.array(SetSchema),
    })
    .nullable(),
  nutrition: z
    .object({
      calories: z.number().nullable(),
      proteinG: z.number().nullable(),
      carbsG: z.number().nullable(),
      fatG: z.number().nullable(),
    })
    .nullable(),
  weightKg: z.number().nullable(),
  summary: z.string(),
});

const SYSTEM_PROMPT = `You turn one person's spoken or typed note about THEIR OWN day into a
structured draft for Glow, a personal habit tracker. The person reviews and
edits the draft before anything is saved — you fill a form, you don't decide.

Extract ONLY what they explicitly said about their own day. Anything not
mentioned stays null / empty. Never invent, never round a claim up, never add
advice. The note may be in German or English.

Fields:
- habitIdsDone: the user's habit list is provided as "id: name" lines. Include
  an id ONLY when the note clearly states that habit was done today. Statements
  of intent ("I still need to drink water") do NOT count.
- skinAmDone / skinPmDone: true only if they said they did that routine, false
  only if they said they skipped it, otherwise null.
- stretchDone: true only if they said they stretched / did mobility after
  training, otherwise null.
- training: only if they said they trained TODAY. activity is a short label in
  the note's language ("Calisthenics", "Push day", "Lauf"). Sets only for
  exercises with stated reps (weight optional, in kg). durationMinutes only if
  stated.
- nutrition: only if they described what they ATE today. If they stated their
  own numbers, use those. If they described food ("chicken with rice and a
  protein shake"), estimate calories and macros FOR THAT DESCRIBED INTAKE as an
  honest draft — this is transcription help for their own log, not a
  recommendation. Fill only what the description supports; leave the rest null.
  NEVER output a target, goal, or suggested intake of any kind.
- weightKg: only if they stated their current body weight.
- summary: ONE short plain sentence, in the same language as the note, listing
  what you picked up ("Training 40 min, Abendroutine, ca. 2.100 kcal notiert").
  No advice, no praise, no emoji.`;

function errorResponse(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let user, supabase;
  try {
    ({ user, supabase } = await requireUser());
  } catch {
    return errorResponse(401, "Not authenticated");
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return errorResponse(503, "Voice logging isn't configured (OPENAI_API_KEY is not set)");
  }

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const text = form.get("text");
    const client = new OpenAI({ apiKey });

    let note = "";
    if (audio instanceof File && audio.size > 0) {
      if (audio.size > MAX_AUDIO_BYTES) {
        return errorResponse(413, "That recording is too long — try a shorter one.");
      }
      const transcription = await client.audio.transcriptions.create({
        file: audio,
        model: TRANSCRIBE_MODEL,
      });
      note = transcription.text.trim();
    } else if (typeof text === "string") {
      note = text.trim();
    }

    if (!note) {
      return errorResponse(400, "Couldn't hear anything in that — try again.");
    }
    note = note.slice(0, MAX_TEXT_CHARS);

    const todayIso = todayInTimeZone(cookies().get("glow-tz")?.value);
    const context = await loadQuickLogContext(supabase, user.id, todayIso);

    const habitLines =
      context.habits.map((h) => `${h.id}: ${h.name}`).join("\n") || "(none)";
    const completion = await client.chat.completions.parse({
      model: MODEL,
      max_tokens: 1200,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `My habit list (id: name):\n${habitLines}\n\nI have an AM skincare routine: ${
            context.skin.am ? "yes" : "no"
          }. A PM routine: ${context.skin.pm ? "yes" : "no"}.\n\nMy note about today:\n${note}`,
        },
      ],
      response_format: zodResponseFormat(ParseSchema, "quick_log_parse"),
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal || !message?.parsed) {
      return errorResponse(502, "Couldn't make sense of that — try rephrasing.");
    }

    // The clamp/allowlist backstop lives in lib/quickLog.ts, shared with tests.
    const parsed = sanitizeParsed(message.parsed, context);
    return NextResponse.json({ transcript: note, parsed });
  } catch {
    return errorResponse(500, "Something went wrong while listening — try again.");
  }
}
