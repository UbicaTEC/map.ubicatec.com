"use client";

import { CalendarDays, Map, Menu, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { Mark } from "~/components/ui/mark";
import { cn } from "~/lib/cn";

export function Header() {
  const pathname = usePathname();
  const links = [
    {
      label: "Eventos",
      href: pathname === "/" ? "#eventos" : "/#eventos",
      icon: CalendarDays,
    },
    { label: "Mapa", href: "/mapa", icon: Map },
  ];
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="border-tinta bg-base text-tinta relative z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 md:h-16 md:gap-6 md:px-6"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <Link
        href="/"
        aria-label="UbicaTec, inicio"
        onClick={() => setOpen(false)}
        className="mr-auto inline-flex min-h-11 items-center"
      >
        <Mark className="dark:[&_img]:invert" />
      </Link>

      <button
        type="button"
        ref={toggle}
        aria-expanded={open}
        aria-controls="navegacion-principal"
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        onClick={() => setOpen(!open)}
        className="hover:bg-azul-senal/10 text-azul-senal order-last grid size-11 place-items-center md:hidden"
      >
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </button>

      <nav
        id="navegacion-principal"
        aria-label="Principal"
        className={cn(
          "bg-base border-tinta absolute inset-x-0 top-full flex-col border-y p-2 shadow-md md:static md:flex md:flex-row md:gap-2 md:border-0 md:p-0 md:shadow-none",
          open ? "flex" : "hidden",
        )}
      >
        {links.map(({ href, label, icon: Icon }) => (
          <a
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className="uppercase-señal hover:bg-azul-senal/10 hover:text-azul-senal flex min-h-12 items-center gap-2 px-4 font-extrabold md:min-h-11"
          >
            <Icon aria-hidden className="text-azul-senal size-5" />
            {label}
          </a>
        ))}
      </nav>

      <button
        type="button"
        disabled
        title="Inicio de sesión próximamente"
        className="uppercase-señal border-azul-senal/30 bg-azul-senal/5 text-azul-senal flex h-9 items-center gap-2 border px-3 text-sm font-extrabold whitespace-nowrap disabled:cursor-not-allowed md:h-10 md:px-4"
      >
        <UserRound aria-hidden className="hidden size-4 min-[360px]:block" />
        Iniciar sesión
      </button>
    </header>
  );
}
