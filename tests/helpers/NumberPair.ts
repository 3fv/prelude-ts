/** Two numbers, the input of the applicative tests. */
export interface NumberPair {
  /** The first number. */
  a: number
  /** The second number. */
  b: number
}

/** Three numbers, the input of the applicative tests. */
export interface NumberTriple extends NumberPair {
  /** The third number. */
  c: number
}
