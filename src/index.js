import libphonenumber from 'google-libphonenumber';

const phoneUtil = libphonenumber.PhoneNumberUtil.getInstance();
const PhoneNumberFormat = libphonenumber.PhoneNumberFormat;

function response(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}

function normalizePhoneInput(value) {
  return String(value || '')
    .trim()
    .replace(/[^\d+]/g, '');
}

function normalizeCountry(value) {
  return String(value || '')
    .trim()
    .toUpperCase();
}

function getParseErrorMessage(error) {
  const message = String(error?.message || error || '');

  if (message.includes('NOT_A_NUMBER')) {
    return 'PHONE_NOT_A_NUMBER';
  }

  if (message.includes('TOO_SHORT')) {
    return 'PHONE_TOO_SHORT';
  }

  if (message.includes('TOO_LONG')) {
    return 'PHONE_TOO_LONG';
  }

  if (message.includes('INVALID_COUNTRY_CODE')) {
    return 'INVALID_COUNTRY_CODE';
  }

  if (message.includes('Invalid country calling code')) {
    return 'INVALID_COUNTRY_CODE';
  }

  if (message.includes('Missing or invalid default region')) {
    return 'COUNTRY_REQUIRED';
  }

  return 'PHONE_PARSE_ERROR';
}

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';

    try {
      if (request.method === 'OPTIONS') {
        return response({ ok: true }, 200, allowedOrigin);
      }

      if (request.method === 'GET') {
        return response(
          {
            name: 'phone-validator',
            status: 'ok',
            method: 'POST',
            body_example: {
              phone: '+79991234567',
              country: 'RU',
            },
          },
          200,
          allowedOrigin
        );
      }

      if (request.method !== 'POST') {
        return response(
          {
            ok: false,
            valid: false,
            error: {
              code: 'METHOD_NOT_ALLOWED',
              message: 'Use POST request',
            },
          },
          405,
          allowedOrigin
        );
      }

      const contentType = request.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        return response(
          {
            ok: false,
            valid: false,
            error: {
              code: 'INVALID_CONTENT_TYPE',
              message: 'Content-Type must be application/json',
            },
          },
          415,
          allowedOrigin
        );
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return response(
          {
            ok: false,
            valid: false,
            error: {
              code: 'INVALID_JSON',
              message: 'Request body must be valid JSON',
            },
          },
          400,
          allowedOrigin
        );
      }

      const phone = normalizePhoneInput(body.phone);
      const country = normalizeCountry(body.country || env.DEFAULT_COUNTRY || '');

      if (!phone) {
        return response(
          {
            ok: false,
            valid: false,
            possible: false,
            e164: null,
            country: null,
            error: {
              code: 'PHONE_REQUIRED',
              message: 'Phone is required',
            },
          },
          400,
          allowedOrigin
        );
      }

      if (phone.length > 32) {
        return response(
          {
            ok: false,
            valid: false,
            possible: false,
            e164: null,
            country: null,
            error: {
              code: 'PHONE_TOO_LONG',
              message: 'Phone is too long',
            },
          },
          400,
          allowedOrigin
        );
      }

      if (!phone.startsWith('+') && !country) {
        return response(
          {
            ok: false,
            valid: false,
            possible: false,
            e164: null,
            country: null,
            error: {
              code: 'COUNTRY_REQUIRED',
              message: 'Country is required when phone does not start with +',
            },
          },
          400,
          allowedOrigin
        );
      }

      let parsed;

      try {
        parsed = country
          ? phoneUtil.parseAndKeepRawInput(phone, country)
          : phoneUtil.parseAndKeepRawInput(phone);
      } catch (error) {
        return response(
          {
            ok: true,
            valid: false,
            possible: false,
            e164: null,
            country: null,
            error: {
              code: getParseErrorMessage(error),
              message: 'Phone number could not be parsed',
            },
          },
          200,
          allowedOrigin
        );
      }

      const possible = phoneUtil.isPossibleNumber(parsed);
      const valid = phoneUtil.isValidNumber(parsed);
      const detectedCountry = phoneUtil.getRegionCodeForNumber(parsed) || null;

      return response(
        {
          ok: true,
          valid,
          possible,
          e164: valid
            ? phoneUtil.format(parsed, PhoneNumberFormat.E164)
            : null,
          country: detectedCountry,
          error: valid
            ? null
            : {
                code: possible ? 'PHONE_INVALID' : 'PHONE_NOT_POSSIBLE',
                message: possible
                  ? 'Phone number has possible length but is not valid'
                  : 'Phone number is not possible',
              },
        },
        200,
        allowedOrigin
      );
    } catch {
      return response(
        {
          ok: false,
          valid: false,
          possible: false,
          e164: null,
          country: null,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Internal server error',
          },
        },
        500,
        allowedOrigin
      );
    }
  },
};
