// Missing or broken e-mail configuration. Its message names a setting, never a recipient, so it
// is safe to store in Notification.lastError and to log.
export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailConfigError";
  }
}

// The recipient is a placeholder of an anonymised order (@….invalid). Carries no address.
export class UndeliverableAddressError extends Error {
  constructor() {
    super("The recipient address is an anonymised placeholder");
    this.name = "UndeliverableAddressError";
  }
}
