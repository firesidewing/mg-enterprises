import type { APIRoute } from 'astro';
import { metric } from '@vercel/functions';
import { Resend } from 'resend';

export const prerender = false;

const AUDIENCE_LABELS: Record<string, string> = {
  'end-user': 'End-User Organization',
  partner: 'Channel Partner / Systems Integrator',
};

const PROGRAM_LABELS: Record<string, string> = {
  buyback: 'Enterprise Device Buyback',
  maintenance: 'Spectralink 3 / 6 / 12-Month Maintenance',
  refresh: 'Technology Refresh & Offset Plan',
  combined: 'Combined Buyback + Maintenance',
};

const FAMILY_LABELS: Record<string, string> = {
  spectralink: 'Spectralink',
  'apple-ios': 'Apple iOS',
  android: 'Android Enterprise',
  zebra: 'Zebra',
  cisco: 'Cisco',
  'other-oem': 'Ascom / Mitel / Avaya / NEC',
  'mixed-fleet': 'Mixed Multi-OEM Fleet',
};

const AGE_LABELS: Record<string, string> = {
  'under-2': 'Under 2 years',
  '2-3': '2–3 years',
  '3-4': '3–4 years',
  '4-5': '4–5 years',
  '5-plus': '5+ years',
};

interface AssessmentPayload {
  audience: string;
  program: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  family: string;
  quantity: string;
  age: string;
  illustrativeEstimate: string;
  details: string;
  website: string;
}

function readEnv(key: string): string {
  const fromProcess = typeof process !== 'undefined' ? process.env[key] : undefined;
  const fromMeta = (import.meta.env as Record<string, string | undefined>)[key];
  return (fromProcess ?? fromMeta ?? '').trim();
}

function cleanField(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function buildInternalEmailHtml(data: {
  audienceLabel: string;
  programLabel: string;
  familyLabel: string;
  ageLabel: string;
  payload: AssessmentPayload;
}): string {
  const { audienceLabel, programLabel, familyLabel, ageLabel, payload } = data;

  const rows: Array<[string, string]> = [
    ['Contact Name', payload.name],
    ['Organization', payload.company],
    ['Work Email', payload.email],
    ...(payload.phone ? ([['Phone', payload.phone]] as Array<[string, string]>) : []),
    ['Inquiring As', audienceLabel],
    ['Program Focus', programLabel],
    ['Primary Device Family', familyLabel],
    ['Estimated Quantity', payload.quantity ? `${payload.quantity} units` : 'Not specified'],
    ['Average Age Owned', ageLabel],
    ...(payload.illustrativeEstimate
      ? ([['Calculator Rough Estimate', `${payload.illustrativeEstimate} (illustrative)`]] as Array<[string, string]>)
      : []),
  ];

  const tableRows = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e3ded4;color:#526071;font-size:13px;font-weight:600;width:210px;vertical-align:top;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e3ded4;color:#0b1d35;font-size:14px;vertical-align:top;">
            ${escapeHtml(value)}
          </td>
        </tr>`
    )
    .join('');

  const notesBlock = payload.details
    ? `
      <div style="margin-top:20px;padding:16px 18px;background:#f4f1ea;border-left:3px solid #b58c3c;border-radius:3px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#526071;">
          Models, Contract Term, or Upgrade Timeline
        </p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#0b1d35;white-space:pre-wrap;">${escapeHtml(payload.details)}</p>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en-CA">
  <body style="margin:0;padding:24px;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b1d35;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:6px;overflow:hidden;border:1px solid #e3ded4;">
      <div style="background:#0b1d35;padding:24px 28px;color:#f7f5f0;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#dfb768;">
          MG Enterprises · Recovery Assessment Request
        </p>
        <h1 style="margin:8px 0 0;font-size:22px;line-height:1.25;font-weight:600;color:#ffffff;">
          New request from ${escapeHtml(payload.company)}
        </h1>
      </div>

      <div style="padding:24px 28px;">
        <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
          ${tableRows}
        </table>
        ${notesBlock}
        <p style="margin:22px 0 0;font-size:12.5px;color:#526071;">
          Reply directly to this email to respond to ${escapeHtml(payload.name)} (${escapeHtml(payload.email)}).
        </p>
      </div>
    </div>
  </body>
</html>`;
}

function buildInternalEmailText(data: {
  audienceLabel: string;
  programLabel: string;
  familyLabel: string;
  ageLabel: string;
  payload: AssessmentPayload;
}): string {
  const { audienceLabel, programLabel, familyLabel, ageLabel, payload } = data;
  return [
    'MG Enterprises — Equipment Recovery Assessment Request',
    '====================================================',
    `Contact: ${payload.name} (${payload.company})`,
    `Email: ${payload.email}`,
    payload.phone ? `Phone: ${payload.phone}` : null,
    `Inquiring As: ${audienceLabel}`,
    `Program Focus: ${programLabel}`,
    `Primary Device Family: ${familyLabel}`,
    `Estimated Quantity: ${payload.quantity || 'Not specified'}`,
    `Average Age Owned: ${ageLabel}`,
    payload.illustrativeEstimate
      ? `Calculator Rough Estimate: ${payload.illustrativeEstimate} (illustrative)`
      : null,
    payload.details ? `\nDetails / Notes:\n${payload.details}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildConfirmationEmailHtml(data: {
  programLabel: string;
  familyLabel: string;
  payload: AssessmentPayload;
}): string {
  const { programLabel, familyLabel, payload } = data;
  return `<!doctype html>
<html lang="en-CA">
  <body style="margin:0;padding:24px;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b1d35;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:6px;overflow:hidden;border:1px solid #e3ded4;">
      <div style="background:#0b1d35;padding:24px 28px;color:#f7f5f0;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#dfb768;">
          MG Enterprises
        </p>
        <h1 style="margin:8px 0 0;font-size:21px;line-height:1.25;font-weight:600;color:#ffffff;">
          We've received your Equipment Recovery Assessment request
        </h1>
      </div>
      <div style="padding:24px 28px;font-size:14.5px;line-height:1.65;color:#27364a;">
        <p style="margin:0 0 14px;">Hi ${escapeHtml(payload.name)},</p>
        <p style="margin:0 0 14px;">
          Thank you for reaching out to MG Enterprises regarding <strong>${escapeHtml(programLabel)}</strong> for <strong>${escapeHtml(payload.company)}</strong> (${escapeHtml(payload.quantity || 'unspecified')} ${escapeHtml(familyLabel)} units).
        </p>
        <p style="margin:0 0 14px;">
          Our team is reviewing your fleet details and will follow up shortly with next steps on model eligibility, capital recovery options, or Spectralink maintenance terms.
        </p>
        <p style="margin:20px 0 0;font-size:12.5px;color:#526071;">
          All assessments are confidential and non-binding. Any illustrative estimates are subject to model eligibility, device condition, and program terms.
        </p>
      </div>
    </div>
  </body>
</html>`;
}

export const POST: APIRoute = async ({ request }) => {
  const startedAt = performance.now();

  let raw: Record<string, unknown>;
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    metric('assessment.submitted', 1, { outcome: 'validation_error' });
    return jsonResponse({ error: 'Invalid request payload.' }, 400);
  }

  const payload: AssessmentPayload = {
    audience: cleanField(raw.audience || 'end-user', 40),
    program: cleanField(raw.program || 'buyback', 40),
    name: cleanField(raw.name, 120),
    company: cleanField(raw.company, 160),
    email: cleanField(raw.email, 200),
    phone: cleanField(raw.phone, 40),
    family: cleanField(raw.family || 'spectralink', 60),
    quantity: cleanField(raw.quantity, 20),
    age: cleanField(raw.age || '3-4', 30),
    illustrativeEstimate: cleanField(raw.illustrativeEstimate, 100),
    details: cleanField(raw.details, 3000),
    website: cleanField(raw.website, 200),
  };

  // Honeypot trap: silently accept bot submissions without sending mail
  if (payload.website) {
    metric('assessment.submitted', 1, { outcome: 'honeypot' });
    return jsonResponse({ ok: true });
  }

  const safeAudience = payload.audience in AUDIENCE_LABELS ? payload.audience : 'end-user';
  const safeProgram = payload.program in PROGRAM_LABELS ? payload.program : 'buyback';

  if (
    !payload.name ||
    !payload.company ||
    !payload.email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)
  ) {
    metric('assessment.submitted', 1, {
      outcome: 'validation_error',
      audience: safeAudience,
      program: safeProgram,
    });
    return jsonResponse(
      {
        error:
          'Please provide your name, organization name, and a valid work email so MG Enterprises can prepare your assessment.',
      },
      400
    );
  }

  const apiKey = readEnv('RESEND_API_KEY');
  const toRaw = readEnv('ASSESSMENT_TO_EMAIL');
  const fromAddress = readEnv('ASSESSMENT_FROM_EMAIL') || 'MG Enterprises <onboarding@resend.dev>';
  const sendConfirmation = readEnv('ASSESSMENT_SEND_CONFIRMATION').toLowerCase() === 'true';

  const toRecipients = toRaw
    .split(',')
    .map((addr) => addr.trim())
    .filter(Boolean);

  if (!apiKey || toRecipients.length === 0) {
    console.error('[assessment] Missing RESEND_API_KEY or ASSESSMENT_TO_EMAIL environment variable.');
    metric('assessment.submitted', 1, {
      outcome: 'config_error',
      audience: safeAudience,
      program: safeProgram,
    });
    return jsonResponse(
      {
        error:
          'Email delivery is not fully configured yet. Please set ASSESSMENT_TO_EMAIL in Vercel environment variables.',
      },
      503
    );
  }

  const audienceLabel = AUDIENCE_LABELS[safeAudience];
  const programLabel = PROGRAM_LABELS[safeProgram];
  const familyLabel = FAMILY_LABELS[payload.family] ?? (payload.family || 'Enterprise Fleet');
  const ageLabel = AGE_LABELS[payload.age] ?? (payload.age || 'Not specified');

  const subjectPrefix = safeAudience === 'partner' ? '[Partner Inquiry]' : '[Recovery Request]';
  const qtyText = payload.quantity ? ` — ${payload.quantity} ${familyLabel}` : '';
  const subject = `${subjectPrefix} ${payload.company}${qtyText}`;

  const resend = new Resend(apiKey);

  try {
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: toRecipients,
      replyTo: payload.email,
      subject,
      html: buildInternalEmailHtml({ audienceLabel, programLabel, familyLabel, ageLabel, payload }),
      text: buildInternalEmailText({ audienceLabel, programLabel, familyLabel, ageLabel, payload }),
    });

    if (error) {
      console.error('[assessment] Resend API error:', error);
      metric('assessment.submitted', 1, {
        outcome: 'error',
        audience: safeAudience,
        program: safeProgram,
      });
      metric('assessment.email_duration_ms', performance.now() - startedAt, { outcome: 'error' });
      return jsonResponse(
        { error: 'Unable to deliver your request right now. Please try again shortly.' },
        502
      );
    }

    // Optional confirmation receipt to submitter (enable once a custom sending domain is verified in Resend)
    if (sendConfirmation) {
      const confirmationResult = await resend.emails.send({
        from: fromAddress,
        to: [payload.email],
        replyTo: toRecipients[0],
        subject: 'We received your MG Enterprises Equipment Recovery Assessment request',
        html: buildConfirmationEmailHtml({ programLabel, familyLabel, payload }),
        text: `Hi ${payload.name},\n\nThank you for contacting MG Enterprises regarding ${programLabel} for ${payload.company}. Our team is reviewing your fleet details and will follow up shortly.\n\n— MG Enterprises`,
      });
      if (confirmationResult.error) {
        console.warn('[assessment] Submitter confirmation email failed:', confirmationResult.error);
      }
    }

    metric('assessment.submitted', 1, {
      outcome: 'success',
      audience: safeAudience,
      program: safeProgram,
    });
    metric('assessment.email_duration_ms', performance.now() - startedAt, { outcome: 'success' });

    return jsonResponse({ ok: true, id: data?.id });
  } catch (err) {
    console.error('[assessment] Unexpected error sending email:', err);
    metric('assessment.submitted', 1, {
      outcome: 'error',
      audience: safeAudience,
      program: safeProgram,
    });
    metric('assessment.email_duration_ms', performance.now() - startedAt, { outcome: 'error' });
    return jsonResponse(
      { error: 'Unable to deliver your request right now. Please try again shortly.' },
      500
    );
  }
};
