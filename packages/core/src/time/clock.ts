/** Source of the current time, injected so that time-dependent code stays testable. */
export interface Clock {
  now(): Date;
}
