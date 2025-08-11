import * as React from 'react'
type Props = { checked?: boolean, onCheckedChange?: (v:boolean)=>void } & React.HTMLAttributes<HTMLButtonElement>
export function Switch({ checked=false, onCheckedChange, ...rest }: Props) {
  return (
    <button
      aria-pressed={checked}
      onClick={()=>onCheckedChange && onCheckedChange(!checked)}
      className={
        (checked? 'bg-orange-500' : 'bg-gray-300') + ' relative inline-flex h-5 w-9 items-center rounded-full transition-colors'
      }
      {...rest}
    >
      <span className={(checked? 'translate-x-5' : 'translate-x-1') + ' inline-block h-4 w-4 transform rounded-full bg-white transition-transform'} />
    </button>
  )
}