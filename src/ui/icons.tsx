import type { ReactNode } from "react";

type IconProps = { className?: string };

function Icon({ className = "size-6", children }: IconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const CheckIcon = (props: IconProps) => <Icon {...props}><path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth={2.4} /></Icon>;
export const ShareIcon = (props: IconProps) => <Icon {...props}><path d="M12 15V3.5M8 7l4-3.5L16 7M8 11H5.5v9.5h13V11H16" /></Icon>;
export const LaptopIcon = (props: IconProps) => <Icon {...props}><rect x="5" y="5" width="14" height="10" rx="1.5" /><path d="M2.5 19h19" /></Icon>;
export const CatIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 4.5 8.6 7a9.6 9.6 0 0 1 6.8 0l4.1-2.5v8.2c0 4.2-3.3 7.1-7.5 7.1s-7.5-2.9-7.5-7.1Z" />
    <path d="M9 12v.6M15 12v.6M10.8 15.4 12 16.3l1.2-.9" />
  </Icon>
);
export const CupIcon = (props: IconProps) => <Icon {...props}><path d="M4.5 9.5h12v5.2a4.8 4.8 0 0 1-4.8 4.8H9.3a4.8 4.8 0 0 1-4.8-4.8ZM16.5 11h1.2a2.4 2.4 0 0 1 0 4.8h-1.4M8.5 3.5v2.8M12.5 3.5v2.8" /></Icon>;
export const RotateLeftIcon = (props: IconProps) => <Icon {...props}><path d="M4.5 5v5h5M5 10a7.5 7.5 0 1 1-.4 4.5" /></Icon>;
export const RotateRightIcon = (props: IconProps) => <Icon {...props}><path d="M19.5 5v5h-5M19 10a7.5 7.5 0 1 0 .4 4.5" /></Icon>;
