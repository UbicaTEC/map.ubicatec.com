import Image from "next/image";
import Link from "next/link";

import { EmptyState } from "~/components/ui/empty-state";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-16">
      <span className="inline-flex items-center justify-center gap-2.5">
        <Image
          src="/brand/logo-dark.svg"
          alt=""
          width={38}
          height={44}
          unoptimized
          className="block"
          style={{ width: 38, height: 44 }}
        />
        <span className="uppercase-señal text-2xl leading-none font-black">
          Ubica<span className="text-azul-senal">Tec</span>
        </span>
      </span>
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        <p
          aria-hidden
          className="text-azul-senal font-mono text-6xl font-black tracking-tight"
        >
          404
        </p>
        <EmptyState
          className="w-full"
          title="Esta página no está en el mapa"
          description="La ruta que buscaste no existe o se movió. Vuelve al mapa para seguir explorando el campus."
          action={
            <Link
              href="/"
              className="uppercase-señal border-azul-senal bg-azul-senal hover:text-azul-senal inline-flex h-11 items-center border px-5 font-mono text-base text-[11px] font-extrabold tracking-[0.08em] transition-colors hover:bg-transparent"
            >
              Volver al mapa
            </Link>
          }
        />
      </div>
    </main>
  );
}
