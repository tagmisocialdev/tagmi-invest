export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, options) {
  let response
  try {
    response = await fetch(`/api${path}`, options)
  } catch {
    throw new ApiError('We could not reach TagMi. Check your connection and try again.', 0)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    throw new ApiError(body?.error ?? 'Something went wrong. Please try again.', response.status)
  }
  return body
}

export const api = {
  get: path => request(path),
  post: (path, data = {}) => request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }),
}
