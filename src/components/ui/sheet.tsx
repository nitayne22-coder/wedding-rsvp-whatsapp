import * as React from 'react'
const Ctx = React.createContext<{open:boolean,setOpen:(b:boolean)=>void}|null>(null)
export function Sheet({children}:{children:React.ReactNode}){
  const [open,setOpen] = React.useState(false)
  return <Ctx.Provider value={{open,setOpen}}>{children}</Ctx.Provider>
}
export function SheetTrigger({children}:{children:React.ReactNode}){
  const ctx = React.useContext(Ctx)!
  return React.cloneElement(children as any, { onClick: ()=>ctx.setOpen(true) })
}
export function SheetContent({children, side='left', className}:{children:React.ReactNode, side?:'left'|'right', className?:string}){
  const ctx = React.useContext(Ctx)!
  if(!ctx.open) return null
  return (
    <div className='fixed inset-0 z-50'>
      <div className='absolute inset-0 bg-black/30' onClick={()=>ctx.setOpen(false)} />
      <div className={'absolute top-0 h-full w-full max-w-md bg-white shadow-xl p-4 ' + (side==='left'?'left-0':'right-0') + ' ' + (className||'')}>
        {children}
      </div>
    </div>
  )
}
export function SheetHeader({children}:{children:React.ReactNode}){ return <div className='mb-2'>{children}</div> }
export function SheetTitle({children}:{children:React.ReactNode}){ return <div className='text-lg font-semibold'>{children}</div> }