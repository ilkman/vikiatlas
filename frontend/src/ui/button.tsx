// Local shadcn/ui button, adapted for the atlas toolbar. See THIRD_PARTY.md.
import type { ComponentProps } from 'react'
import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-45 disabled:pointer-events-none transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white hover:brightness-110',
        ghost: 'hover:bg-muted hover:text-ink',
        outline: 'border border-line bg-paper hover:bg-muted',
      },
      size: {
        default: 'h-10 px-4',
        icon: 'size-9',
        sm: 'h-8 px-2.5 text-[13px]',
      },
    },
    defaultVariants: { variant: 'ghost', size: 'default' },
  },
)

type Props = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, size, asChild, ...props }: Props) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp className={twMerge(clsx(buttonVariants({ variant, size }), className))} {...props} />
}
