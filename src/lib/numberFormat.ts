// A US-English number formatter, built on its first use: building them all while the page loads blocks a slow phone.
export function numberFormat(options: Intl.NumberFormatOptions): (value: number) => string {
  let formatter: Intl.NumberFormat | undefined
  return (value) => (formatter ??= new Intl.NumberFormat("en-US", options)).format(value)
}
