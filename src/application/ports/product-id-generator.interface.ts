export interface IProductIdGenerator {
  /** Returns a fresh UUID; implemented by an adapter at the composition root. */
  generate(): string;
}
