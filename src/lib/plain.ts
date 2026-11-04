/**
 * 深拷贝为纯数据。
 *
 * 为什么需要：仓储用 `structuredClone` 做隔离，而它无法克隆 Vue 的响应式 Proxy
 * （直接传 `reactive`/`ref` 里的对象会抛 DataCloneError）。
 * 资产域的数据模型按 JSON 安全设计（无 Date/Map/File），因此 JSON 往返是精确的；
 * 若将来模型引入非 JSON 类型，这里要换成逐字段拷贝。
 */
export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
