/** Domain errors raised by repositories/services; functions map them to ApiError responses. */

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** T-02: registration with an email that already exists. */
export class EmailAlreadyExistsError extends DomainError {
  constructor() {
    super("An account with this email already exists");
  }
}

/** T-04: empty answers are never stored or sent to the AI. */
export class EmptyAnswerError extends DomainError {
  constructor() {
    super("Answer is empty");
  }
}

/** Write attempted on a session that is completed/abandoned. */
export class SessionNotActiveError extends DomainError {
  constructor() {
    super("Interview session is not active");
  }
}

/** The resource does not exist or belongs to another user (indistinguishable on purpose — T-08). */
export class NotFoundError extends DomainError {
  constructor() {
    super("Not found");
  }
}

/** T-03: an interview cannot start until the profile's required fields are filled. */
export class ProfileIncompleteError extends DomainError {
  constructor() {
    super("Profile is incomplete");
  }
}

/** The answer/skip targets a question that is not the current pending one (stale tab, double submit). */
export class QuestionNotCurrentError extends DomainError {
  constructor() {
    super("Question is not the current one");
  }
}

/** A report needs at least one valid analysis. */
export class NothingToReportError extends DomainError {
  constructor() {
    super("No analysed answers to report on");
  }
}

/** A value violated a database CHECK constraint (bad enum, length, range…). */
export class InvalidDataError extends DomainError {
  constructor(public readonly constraint: string | undefined) {
    super("Invalid data");
  }
}

interface PgError {
  code?: string;
  constraint_name?: string;
}

const isPgError = (e: unknown): e is PgError => typeof e === "object" && e !== null && "code" in e;

export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  return isPgError(e) && e.code === "23505" && (!constraint || e.constraint_name === constraint);
}

/** Maps Postgres check/not-null/invalid-text errors to InvalidDataError; rethrows anything else. */
export function mapDbError(e: unknown): never {
  if (isPgError(e) && (e.code === "23514" || e.code === "23502" || e.code === "22P02" || e.code === "22001")) {
    throw new InvalidDataError(e.constraint_name);
  }
  throw e;
}
