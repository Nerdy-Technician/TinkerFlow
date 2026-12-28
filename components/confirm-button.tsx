"use client";

export function ConfirmButton({ message, className, form, children }: { message: string; className?: string; form?: string; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      form={form}
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
