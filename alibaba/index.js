'use strict';

// Alibaba Cloud Function Compute — HTTP handler version.
// Behaviour is intentionally identical to the Cloudflare Worker in ../src/index.js,
// but adapted to the Function Compute Node.js HTTP signature:
//   exports.handler = function (request, response, context) { ... }
// instead of the Fetch API `export default { fetch(request, env) }`.

const libphonenumber = require('google-libphonenumber');

const phoneUtil = libphonenumber.PhoneNumberUtil.getInstance();
const PhoneNumberFormat = libphonenumber.PhoneNumberFormat;

function send(response, statusCode, data, origin) {
  response.setStatusCode(statusCode);
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('access-control-allow-origin', origin || '*');
  response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  response.setHeader('access-control-allow-headers', 'content-type, authorization');
  response.send(JSON.stringify(data));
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

function getHeader(request, name) {
  const headers = request.headers || {};
  const lowerName = name.toLowerCase();

  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lowerName) {
      return headers[key];
    }
  }

  return '';
}

function parseJsonBody(request) {
  if (!request.body) {
    return {};
  }

  const raw = Buffer.isBuffer(request.body)
    ? request.body.toString('utf8')
    : String(request.body);

  if (!raw.trim()) {
    return {};
  }

  return JSON.parse(raw);
}

function getParseErrorCode(error) {
  const message = String((error && error.message) || error || '');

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

exports.handler = function handler(request, response, context) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';

  try {
    const method = String(request.method || '').toUpperCase();

    if (method === 'OPTIONS') {
      return send(response, 200, { ok: true }, allowedOrigin);
    }

    if (method === 'GET') {
      return send(
        response,
        200,
        {
          name: 'phone-validator',
          status: 'ok',
          method: 'POST',
          body_example: {
            phone: '+79991234567',
            country: 'RU',
          },
        },
        allowedOrigin
      );
    }

    if (method !== 'POST') {
      return send(
        response,
        405,
        {
          ok: false,
          valid: false,
          error: {
            code: 'METHOD_NOT_ALLOWED',
            message: 'Use POST request',
          },
        },
        allowedOrigin
      );
    }

    const contentType = getHeader(request, 'content-type');

    if (!contentType.includes('application/json')) {
      return send(
        response,
        415,
        {
          ok: false,
          valid: false,
          error: {
            code: 'INVALID_CONTENT_TYPE',
            message: 'Content-Type must be application/json',
          },
        },
        allowedOrigin
      );
    }

    let body;

    try {
      body = parseJsonBody(request);
    } catch {
      return send(
        response,
        400,
        {
          ok: false,
          valid: false,
          error: {
            code: 'INVALID_JSON',
            message: 'Request body must be valid JSON',
          },
        },
        allowedOrigin
      );
    }

    const phone = normalizePhoneInput(body.phone);
    const country = normalizeCountry(body.country || process.env.DEFAULT_COUNTRY || '');

    if (!phone) {
      return send(
        response,
        400,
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
        allowedOrigin
      );
    }

    if (phone.length > 32) {
      return send(
        response,
        400,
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
        allowedOrigin
      );
    }

    if (!phone.startsWith('+') && !country) {
      return send(
        response,
        400,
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
        allowedOrigin
      );
    }

    let parsed;

    try {
      parsed = country
        ? phoneUtil.parseAndKeepRawInput(phone, country)
        : phoneUtil.parseAndKeepRawInput(phone);
    } catch (error) {
      return send(
        response,
        200,
        {
          ok: true,
          valid: false,
          possible: false,
          e164: null,
          country: null,
          error: {
            code: getParseErrorCode(error),
            message: 'Phone number could not be parsed',
          },
        },
        allowedOrigin
      );
    }

    const possible = phoneUtil.isPossibleNumber(parsed);
    const valid = phoneUtil.isValidNumber(parsed);
    const detectedCountry = phoneUtil.getRegionCodeForNumber(parsed) || null;

    return send(
      response,
      200,
      {
        ok: true,
        valid,
        possible,
        e164: valid ? phoneUtil.format(parsed, PhoneNumberFormat.E164) : null,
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
      allowedOrigin
    );
  } catch {
    return send(
      response,
      500,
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
      process.env.ALLOWED_ORIGIN || '*'
    );
  }
};
