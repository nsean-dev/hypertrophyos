// Type JSON imports loosely so tsc doesn't infer a huge literal for the
// 1MB exercises dataset. Consumers cast to their expected shape.
declare module '*.json' {
  const value: unknown
  export default value
}
