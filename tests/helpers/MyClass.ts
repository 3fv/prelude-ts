import { areEqual, fieldsHashCode } from "@3fv/prelude-ts"

/**
 * @hidden
 */
export class MyClass {
  /** Creates a sample value from its two fields. */
  constructor(
    /** The text field. */
    private field1: string,
    /** The number field. */
    private field2: number
  ) {}
  /** True when `other` has equal fields. */
  equals(other: MyClass): boolean {
    if (!other) {
      return false
    }
    return (
      areEqual(this.field1, other.field1) && areEqual(this.field2, other.field2)
    )
  }
  /** The text field. */
  getField1(): string {
    return this.field1
  }
  /** The number field. */
  getField2(): number {
    return this.field2
  }
  /** The hash code of the two fields. */
  hashCode(): number {
    return fieldsHashCode(this.field1, this.field2)
  }
  /** The fields as text. */
  toString(): string {
    return `{field1: ${this.field1}, field2: ${this.field2}}`
  }
}

/**
 * @hidden
 */
export class MySubclass extends MyClass {
  /** Creates a sample subclass value from its three fields. */
  constructor(
    field1: string,
    field2: number,
    /** The extra text field. */
    private field3: string
  ) {
    super(field1, field2)
    this.field3 = field3
  }
  /** The extra text field. */
  getField3(): string {
    return this.field3
  }
}
