import * as React from 'react'
import { cn } from './utils'
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}
export function Input({ className, ...props }: InputProps) {
  return <input className={cn('w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus-visible:ring-2 focus-visible:ring-orange-400', className)} {...props} />
}