/** A function which always returns `true`. */
export const constTrue = () => true
/** A function which always returns `false`. */
export const constFalse = () => false
/** A function which always returns `null`. */
export const constNull = () => null
/** A function which always returns `undefined`. */
export const constUndefined = () => undefined

/** A function which always returns the given value. */
export const constValueOf =
  <V>(value: V) =>
  () =>
    value
