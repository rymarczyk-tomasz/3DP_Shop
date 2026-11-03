// Missing or broken e-mail configuration. Its message names a setting, never a recipient, so it
// is safe to store in Notification.lastError and to log.
export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailConfigError";
  }
}
