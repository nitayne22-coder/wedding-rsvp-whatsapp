import * as React from 'react'
import { cn } from './utils'

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default'|'secondary'|'outline'|'ghost'|'destructive'
  size?: 'sm'|'md'|'lg'
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, Props>(function Button(
  { className, variant='default', size='md', ...props }, ref
){
  const base = 'inline-flex items-center justify-center gap-1 rounded-2xl border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none'
  const variants: Record<string,string> = {
    default: 'bg-white text-gray-900 border-gray-200 hover:bg-gray-50',
    secondary: 'bg-gray-100 text-gray-900 border-gray-200 hover:bg-gray-200',
    outline: 'bg-transparent text-gray-900 border-gray-300 hover:bg-gray-50',
    ghost: 'bg-transparent border-transparent hover:bg-gray-100',
    destructive: 'bg-red-600 text-white border-red-700 hover:bg-red-700'
  }
  const sizes: Record<string,string> = {
    sm: 'h-8 px-3 py-1',
    md: 'h-9 px-4 py-2',
    lg: 'h-10 px-5 py-2.5'
  }
  return <button ref={ref} className={cn(base, variants[variant], sizes[size], className)} {...props} />
})