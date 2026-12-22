import { HttpError } from './guard.mjs'

// A mistake in what the person typed: shown to them in plain words, never a crash.
export class InputError extends HttpError {
  constructor(message) {
    super(400, message)
    this.name = 'InputError'
  }
}
