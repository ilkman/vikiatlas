import { useEffect, type ReactNode } from 'react'

// Native light dismissal, Escape and focus return without a positioning library.
export function Menu({
  id,
  label,
  trigger,
  children,
}: {
  id: string
  label: string
  trigger: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    const close = () => document.getElementById(id)?.hidePopover()
    window.addEventListener('resize', close)
    return () => window.removeEventListener('resize', close)
  }, [id])
  return (
    <>
      {trigger}
      <div
        id={id}
        role="group"
        aria-label={label}
        popover="auto"
        className={'menu floating ' + (id === 'filters' ? 'filters' : '')}
        onToggle={(e) => {
          const menu = e.currentTarget
          if (!menu.matches(':popover-open')) return
          const button = menu.previousElementSibling!.getBoundingClientRect()
          menu.style.top =
            Math.max(8, Math.min(button.bottom + 8, innerHeight - menu.offsetHeight - 8)) + 'px'
          menu.style.left =
            Math.max(
              8,
              Math.min(button.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8),
            ) + 'px'
          menu.querySelector<HTMLElement>('button,input')?.focus()
        }}
      >
        {children}
      </div>
    </>
  )
}
