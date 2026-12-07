/** A method decorator which binds the method to its instance. */
// any-boundary: a decorator receives the target and the descriptor of any class
export function Bind(): MethodDecorator {
  return function <T>(
    target: object,
    propertyKey: string | symbol,
    descriptor: TypedPropertyDescriptor<T>
  ) {
    const fn = descriptor.value

    return {
      configurable: true,
      get() {
        return (fn as any).bind(this)
      }
    } as TypedPropertyDescriptor<T>
  }
}
