/**
 * CSV export with spreadsheet formula-injection protection.
 * - control characters are removed
 * - a cell whose first visible character could start a formula
 *   (= + - @, their full-width forms, or a leading tab/CR/LF) is prefixed with '
 * - every cell is quoted
 */
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
const FORMULA_START = /^[\s  -​　﻿]*[=+\-@＝＋－＠]/

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '""'
  let s = Array.isArray(value)
    ? value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join('; ')
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value)
  s = s.replace(CONTROL, '')
  if (FORMULA_START.test(s) || /^[\t\r\n]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]): string {
  const head = columns.map((c) => csvCell(c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(','))
  return '﻿' + [head, ...body].join('\r\n')
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
