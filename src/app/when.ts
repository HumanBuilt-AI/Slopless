export function when(value: string) {
  const date = new Date(value)
  return isNaN(date.getTime())
    ? 'an unknown date'
    : date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
}
