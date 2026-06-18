# phone-validator — Alibaba Cloud Function Compute

Alibaba-версия того же API, что и Cloudflare Worker в `../src/index.js`.
Отличие только в формате хендлера: здесь `exports.handler(request, response, context)`
вместо `export default { fetch(request, env) }`.

## Файлы

- `index.js` — HTTP-хендлер (CommonJS, `exports.handler`)
- `package.json` — зависимость `google-libphonenumber`

## Деплой (ручной, через консоль)

1. **Function Compute → Create Function**
   - Function type: **HTTP request handler**
   - Runtime: **Node.js 20**
   - Function name: `phone-validator`
   - Handler: `index.handler`
   - Memory: 512 MB, Timeout: 10 s

2. В WebIDE загрузить `index.js` и `package.json` из этой папки.

3. В терминале WebIDE:
   ```
   npm install --production
   ```

4. **Deploy**.

5. **HTTP Trigger**: methods `GET, POST, OPTIONS`. Для теста — Anonymous;
   для прода — закрыть токеном/gateway.

6. Переменные окружения (Configurations → Environment Variables):
   - `ALLOWED_ORIGIN` = `*` (для прода — конкретный домен)
   - `DEFAULT_COUNTRY` = пусто (или, например, `RU`)

## Проверка

```bash
curl -X POST https://<your-function-url> \
  -H "content-type: application/json" \
  -d '{"phone":"+79991234567"}'
```

Ожидаемый ответ:

```json
{
  "ok": true,
  "valid": true,
  "possible": true,
  "e164": "+79991234567",
  "country": "RU",
  "error": null
}
```

Номер без `+` требует страну:

```json
{ "phone": "9991234567", "country": "RU" }
```
