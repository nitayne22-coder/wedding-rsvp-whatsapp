import * as React from 'react'
import { cn } from './utils'
export function Badge({ className, variant='default', ...props }: React.HTMLAttributes<HTMLSpanElement> & { variant?: 'default'|'secondary'|'outline'|'destructive' }) {
  const base = 'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs'
  const map: any = {
    default: 'bg-gray-900 text-white border-gray-900',
    secondary: 'bg-gray-100 text-gray-900 border-gray-200',
    outline: 'bg-transparent text-gray-700 border-gray-300',
    destructive: 'bg-red-100 text-red-700 border-red-200'
  }
  return <span className={cn(base, map[variant], className)} {...props} />
}