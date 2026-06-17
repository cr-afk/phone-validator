import libphonenumber from 'google-libphonenumber';

const phoneUtil = libphonenumber.PhoneNumberUtil.getInstance();
const PhoneNumberFormat = libphonenumber.PhoneNumberFormat;

function json(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return json({ ok: true }, 200, allowedOrigin);
    }

    if (request.method !== 'POST') {
      return json({ error: 'Use POST request' }, 405, allowedOrigin);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid JSON' }, 400, allowedOrigin);
    }

    const phone = String(body.phone || '').trim();
  const country = String(body.country || '').trim().toUpperCase();

  const parsed = country
    ? phoneUtil.parseAndKeepRawInput(phone, country)
    : phoneUtil.parseAndKeepRawInput(phone);
  
      if (!phone) {
        return json(
          {
            valid: false,
            possible: false,
            e164: null,
            country: null,
            error: 'Phone is required',
          },
          400,
          allowedOrigin
        );
      }

    try {
      const parsed = phoneUtil.parseAndKeepRawInput(phone, country);

      const possible = phoneUtil.isPossibleNumber(parsed);
      const valid = phoneUtil.isValidNumber(parsed);

      return json(
        {
          valid,
          possible,
          e164: valid
            ? phoneUtil.format(parsed, PhoneNumberFormat.E164)
            : null,
          country: phoneUtil.getRegionCodeForNumber(parsed),
        },
        200,
        allowedOrigin
      );
    } catch {
      return json(
        {
          valid: false,
          possible: false,
          e164: null,
          country: null,
        },
        200,
        allowedOrigin
      );
    }
  },
};
